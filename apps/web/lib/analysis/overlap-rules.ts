import { countMatches, makeFinding, matchesOf, type DocumentModel, type Sentence } from './document';
import { deletionFix } from './fixes';
import type { Finding, SectionKind, SectionProfile } from './types';

interface KnowledgePattern {
  concept: string;
  pattern: RegExp;
  why: string;
}

const KNOWLEDGE_PATTERNS: readonly KnowledgePattern[] = [
  {
    concept: 'Definition of a widely known technology',
    pattern: /\b(?:JSON|YAML|XML|HTML|CSS|CSV|Markdown|Docker|SQL|REST|GraphQL) (?:stands for|is an?|is the)\b[^.!?\n]*/gi,
    why: 'The model already knows this definition from training, so restating it does not change how the agent behaves.',
  },
  {
    concept: 'Version-control definition',
    pattern: /\bGit is a (?:distributed )?version control\b[^.!?\n]*/gi,
    why: 'Basic Git definitions are common knowledge and do not change how a capable agent runs Git commands.',
  },
  {
    concept: 'Regular expression definition',
    pattern: /\bregular expressions? (?:are|is)\b[^.!?\n]*/gi,
    why: 'This restates a textbook definition that the model applies without help.',
  },
  {
    concept: 'Basic programming concept',
    pattern: /\ba (?:variable|function|loop|array|class|object|callback|promise|closure|pointer|hash map|database index) (?:is|stores|holds|represents|allows|lets)\b[^.!?\n]*/gi,
    why: 'This is a textbook definition of a programming concept that the model applies without being told.',
  },
  {
    concept: 'Generic code-quality advice',
    pattern: /\b(?:write|keep|make|maintain|use) (?:clean|readable|maintainable|modular|good|high-quality|meaningful|descriptive|clear) (?:code|names|variable names|function names|functions|commit messages)\b[^.!?\n]*/gi,
    why: 'Capable models already aim for readable code. The sentence changes nothing unless it names a specific convention.',
  },
  {
    concept: 'Generic best-practice reference',
    pattern: /\b(?:follow|adhere to|apply|use) (?:best practices|coding standards|the DRY principle|SOLID principles|industry standards)\b[^.!?\n]*/gi,
    why: 'Appeals to best practices are vague. The model already applies them, so only the specific practices matter.',
  },
  {
    concept: 'Generic error-handling advice',
    pattern: /\b(?:handle|catch) errors? (?:gracefully|properly|appropriately)\b[^.!?\n]*/gi,
    why: 'Handling errors properly is the default behaviour. The sentence does not say which errors or what response is expected.',
  },
  {
    concept: 'Generic testing advice',
    pattern: /\b(?:make sure|be sure|remember) to (?:test|review|check|verify) (?:your|the) (?:code|work|changes)\b[^.!?\n]*/gi,
    why: 'Generic reminders to test are already part of normal agent behaviour. A specific test command adds real value.',
  },
  {
    concept: 'Persona filler',
    pattern: /\bYou are (?:a|an) (?:helpful|knowledgeable|expert|skilled|world-class|senior|friendly)\b[^.!?\n]*/gi,
    why: 'A persona line without a task-specific rule has little effect on behaviour.',
  },
  {
    concept: 'Generic tone instruction',
    pattern: /\b(?:be|stay) (?:concise|clear|consistent|thorough|helpful|professional|accurate|friendly)\b[^.!?\n]*/gi,
    why: 'Tone adjectives without a concrete rule give the model no new behaviour to adopt.',
  },
  {
    concept: 'Generic reasoning instruction',
    pattern: /\b(?:think|reason) (?:carefully|step[- ]by[- ]step|critically|thoroughly)\b[^.!?\n]*/gi,
    why: 'Capable models already reason before answering. This instruction rarely changes the output.',
  },
];

const SPECIALISED_MARKERS: readonly RegExp[] = [
  /`[^`]+`/,
  /\b(?:MUST|NEVER|ALWAYS|DO NOT|SHALL)\b/,
  /\b[A-Z][A-Z0-9]+_[A-Z0-9_]+\b/,
  /(?:^|\s)(?:\.{0,2}\/)?[\w.-]+\/[\w./-]+/,
  /\b\d+(?:\.\d+)?\s?(?:ms|s|MB|KB|GB|%|lines|words|characters|tokens)\b/,
  /\b(?:this repo|this project|our|we use|internal|workspace|the team|in this codebase)\b/i,
  /\b(?:npm|pnpm|yarn|curl|kubectl)\s+\w+/,
];

// Global copies for counting, built once. The originals stay non-global, so .test() keeps no state.
const SPECIALISED_COUNTERS = SPECIALISED_MARKERS.map((marker) => new RegExp(marker.source, `${marker.flags}g`));

function specialisedSignals(sentence: string): number {
  let total = 0;
  for (const counter of SPECIALISED_COUNTERS) total += countMatches(sentence, counter);
  return total;
}

function classify(generalSentences: number, signals: number): SectionKind {
  if (generalSentences > 0 && signals > 0) return 'mixed';
  if (generalSentences > 0) return 'general';
  if (signals > 0) return 'specialised';
  return 'neutral';
}

function sentenceIndexAt(sentences: Sentence[], position: number): number {
  return sentences.findIndex((sentence) => sentence.from <= position && position < sentence.to);
}

export function analyzeOverlap(model: DocumentModel): { findings: Finding[]; sections: SectionProfile[] } {
  const { text, masked, sentences, outline } = model;
  const findings: Finding[] = [];
  const genericSentenceIndexes = new Set<number>();

  for (const { concept, pattern, why } of KNOWLEDGE_PATTERNS) {
    for (const match of matchesOf(masked, pattern)) {
      const index = sentenceIndexAt(sentences, match.from);
      const sentence = index >= 0 ? sentences[index] : undefined;
      if (index >= 0) genericSentenceIndexes.add(index);

      const removable = sentence !== undefined && sentence.kind === 'prose' && specialisedSignals(sentence.text) === 0;
      let end = sentence?.to ?? match.to;
      while (removable && text[end] === ' ') end += 1;

      findings.push(
        makeFinding({
          category: 'overlap',
          rule: 'general-knowledge',
          severity: 'suggestion',
          title: `General knowledge: ${concept}`,
          explanation: why,
          suggestion: removable
            ? 'Delete this sentence. The model already knows it, so it adds tokens without changing behaviour.'
            : 'Keep it only if it names a project-specific convention; otherwise remove it.',
          from: match.from,
          to: match.to,
          fix: removable && sentence ? deletionFix(text, sentence.from, end, 'Remove general knowledge') : undefined,
        }),
      );
    }
  }

  const sections: SectionProfile[] = outline.map((heading) => {
    const generalSentences = sentences.reduce(
      (count, sentence, index) =>
        sentence.from >= heading.bodyFrom && sentence.to <= heading.bodyTo && genericSentenceIndexes.has(index)
          ? count + 1
          : count,
      0,
    );
    const signals = specialisedSignals(text.slice(heading.bodyFrom, heading.bodyTo));
    return {
      title: heading.title,
      level: heading.level,
      from: heading.from,
      kind: classify(generalSentences, signals),
      generalSentences,
      specialisedSignals: signals,
    };
  });

  return { findings, sections };
}
