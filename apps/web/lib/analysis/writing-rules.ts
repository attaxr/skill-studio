import { countWords, escapeRegExp, makeFinding, matchesOf, sentenceTokens, similarity, type DocumentModel } from './document';
import { deletionFix, matchCase, replacementFix } from './fixes';
import type { Finding } from './types';

const VERBOSE_PHRASES: ReadonlyArray<readonly [string, string]> = [
  ['in order to', 'to'],
  ['due to the fact that', 'because'],
  ['make sure that', 'ensure that'],
  ['at this point in time', 'now'],
  ['in the event that', 'if'],
  ['a large number of', 'many'],
  ['has the ability to', 'can'],
  ['is able to', 'can'],
  ['for the purpose of', 'for'],
  ['prior to', 'before'],
  ['with regard to', 'about'],
  ['with respect to', 'about'],
  ['on a daily basis', 'daily'],
  ['each and every', 'every'],
  ['in spite of the fact that', 'although'],
  ['utilizes', 'uses'],
  ['utilizing', 'using'],
  ['utilize', 'use'],
];

function phrasePattern(phrase: string): RegExp {
  return new RegExp(`\\b${escapeRegExp(phrase)}\\b`, 'gi');
}

// Compiled once, not on every analysis.
const VERBOSE_PATTERNS = VERBOSE_PHRASES.map(([phrase, replacement]) => [phrasePattern(phrase), replacement] as const);

const FILLER_PATTERN = /\b(?:very|really|basically|essentially|actually|literally|truly|quite)[ \t]+/gi;

const SENTENCE_START = /(?:^|[.!?:]\s+|\n[ \t]*(?:[-*+]|\d+\.)?[ \t]*)$/;

const GENERIC_INTROS: ReadonlyArray<{ concept: string; pattern: RegExp; deletable: boolean }> = [
  {
    concept: 'Stock opening about the modern world',
    pattern: /\bIn today'?s (?:fast-paced|modern|digital|ever-changing|rapidly evolving|complex|interconnected) (?:world|landscape|era|age|environment),?\s*/g,
    deletable: true,
  },
  {
    concept: 'Stock emphasis phrase',
    pattern: /\bIt(?:'s| is) (?:important|crucial|essential|vital|worth|key) to (?:note|remember|understand|emphasi[sz]e)\b(?: that)?\s*/gi,
    deletable: true,
  },
  {
    concept: 'Stock emphasis phrase',
    pattern: /\bIt is worth noting that\s*/gi,
    deletable: true,
  },
  {
    concept: 'Announcement of what the document does',
    pattern: /\bThis (?:skill|guide|document|section|file) (?:is designed|aims|serves|will help) (?:to|you)\b[^.!?\n]*[.!?]?/gi,
    deletable: false,
  },
  {
    concept: 'Announcement of what the document does',
    pattern: /\bIn this (?:skill|guide|document|section),? (?:we|you|I) (?:will|'ll|are going to|can)\b[^.!?\n]*[.!?]?/gi,
    deletable: false,
  },
  {
    concept: 'Invitation to dive in',
    pattern: /\bLet'?s (?:dive|delve|explore|get started|take a (?:closer )?look)\b[^.!?\n]*[.!?]?/gi,
    deletable: false,
  },
  {
    concept: 'Self-reference to being an AI',
    pattern: /\bAs an AI(?: language model)?\b,?[^.!?\n]*[.!?]?/g,
    deletable: false,
  },
];

const CLOSING_SUMMARY_PATTERN = /\b(?:In conclusion|To summari[sz]e|In summary|All in all)\b,?\s*|\b(?:Overall|Ultimately),\s*/g;

const ARTIFICIAL_PATTERN =
  /\b(delve|delves|delving|tapestry|multifaceted|pivotal|underscore|foster|fostering|game-changer|unlock|empower|elevate|cutting-edge|intricate|nuanced|meticulous(?:ly)?|moreover|furthermore|additionally|navigate the (?:complexities|landscape))\b/gi;

const VAGUE_PATTERN =
  /\b(various|appropriate(?:ly)?|relevant|stuff|things|properly|as needed|as appropriate|as necessary|somehow|somewhat|kind of|sort of|a bit|a few|etc\.?)(?=\s|[.,;:!?)]|$)/gi;

const HEDGE_PATTERN =
  /\b(?:try to|if possible|where appropriate|feel free to|you may want to|you might want to|might want to|should probably|when possible|if you can|if needed)\b/gi;

const LONG_SENTENCE_WORDS = 35;

export function analyzeWriting(model: DocumentModel): Finding[] {
  const { text, masked, sentences } = model;
  const findings: Finding[] = [];

  for (const [pattern, replacement] of VERBOSE_PATTERNS) {
    for (const match of matchesOf(masked, pattern)) {
      findings.push(
        makeFinding({
          category: 'clarity',
          rule: 'verbose-phrase',
          severity: 'suggestion',
          title: `Verbose phrase “${match.value}”`,
          explanation: `“${match.value}” adds words without adding meaning.`,
          suggestion: `Write “${replacement}” instead.`,
          from: match.from,
          to: match.to,
          fix: replacementFix(text, match.from, match.to, matchCase(match.value, replacement), `Change to “${replacement}”`),
        }),
      );
    }
  }

  for (const match of matchesOf(masked, FILLER_PATTERN)) {
    const word = match.value.trim();
    const fix = deletionFix(text, match.from, match.to, 'Remove filler');
    findings.push(
      makeFinding({
        category: 'clarity',
        rule: 'filler',
        severity: 'suggestion',
        title: `Filler word “${word}”`,
        explanation: 'Intensifiers like this rarely change how an agent should act.',
        suggestion: 'Remove the word and keep the instruction.',
        from: match.from,
        to: match.to,
        fix,
      }),
    );
  }

  for (const intro of GENERIC_INTROS) {
    for (const match of matchesOf(masked, intro.pattern)) {
      findings.push(
        makeFinding({
          category: 'clarity',
          rule: 'generic-intro',
          severity: 'suggestion',
          title: intro.concept,
          explanation: 'Generic introductions tell the agent nothing it needs. Start with the instruction itself.',
          suggestion: intro.deletable ? 'Remove the introduction and start with the substance.' : 'Delete the sentence or replace it with the task itself.',
          from: match.from,
          to: match.to,
          // Deleting mid-sentence ("when it is essential to understand X") would break the sentence.
          fix: intro.deletable && SENTENCE_START.test(text.slice(Math.max(0, match.from - 12), match.from)) ? deletionFix(text, match.from, match.to, 'Remove introduction') : undefined,
        }),
      );
    }
  }

  for (const match of matchesOf(masked, CLOSING_SUMMARY_PATTERN)) {
    findings.push(
      makeFinding({
        category: 'clarity',
        rule: 'closing-summary',
        severity: 'suggestion',
        title: 'Summary that repeats earlier content',
        explanation: 'A closing summary restates what the reader has just read and adds tokens without new guidance.',
        suggestion: 'Remove the summary, or replace it with a concrete next step.',
        from: match.from,
        to: match.to,
        fix: deletionFix(text, match.from, match.to, 'Remove summary lead-in'),
      }),
    );
  }

  for (const match of matchesOf(masked, ARTIFICIAL_PATTERN)) {
    findings.push(
      makeFinding({
        category: 'clarity',
        rule: 'artificial-language',
        severity: 'suggestion',
        title: `Stylised word “${match.value}”`,
        explanation: 'Words like this are common in generated prose and read as filler in instructions.',
        suggestion: 'Use plain, specific wording that names the actual behaviour.',
        from: match.from,
        to: match.to,
      }),
    );
  }

  for (const match of matchesOf(masked, VAGUE_PATTERN)) {
    findings.push(
      makeFinding({
        category: 'clarity',
        rule: 'vague-wording',
        severity: 'suggestion',
        title: `Vague term “${match.value}”`,
        explanation: 'The agent cannot act on an unspecified criterion. State the exact condition, value, or scope.',
        suggestion: 'Replace it with the specific criteria, list, or values.',
        from: match.from,
        to: match.to,
      }),
    );
  }

  for (const match of matchesOf(masked, HEDGE_PATTERN)) {
    findings.push(
      makeFinding({
        category: 'instructions',
        rule: 'hedged-instruction',
        severity: 'suggestion',
        title: `Hedged instruction “${match.value}”`,
        explanation: 'The agent may treat a hedged instruction as optional and skip it. State when it applies and what to do.',
        suggestion: 'Write the condition explicitly, for example “When the diff touches X, do Y.”',
        from: match.from,
        to: match.to,
      }),
    );
  }

  for (const sentence of sentences) {
    const words = countWords(sentence.text);
    if (words <= LONG_SENTENCE_WORDS) continue;
    findings.push(
      makeFinding({
        category: 'clarity',
        rule: 'verbose-sentence',
        severity: 'suggestion',
        title: `Long sentence (${words} words)`,
        explanation: 'Long sentences with stacked qualifiers are harder for the agent to apply precisely.',
        suggestion: 'Split the sentence or remove qualifiers that do not change the instruction.',
        from: sentence.from,
        to: sentence.to,
      }),
    );
  }

  findings.push(...repeatedSentences(model));
  return findings;
}

const REPEAT_SIMILARITY = 0.6;

function isRepeat(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  // Jaccard similarity is at most min/max of the set sizes, so most pairs are ruled out without a scan.
  if (Math.min(a.size, b.size) / Math.max(a.size, b.size) < REPEAT_SIMILARITY) return false;
  return similarity(a, b) >= REPEAT_SIMILARITY;
}

function repeatedSentences(model: DocumentModel): Finding[] {
  const { text, sentences } = model;
  const findings: Finding[] = [];
  const seen: Array<ReadonlySet<string>> = [];
  // Identical token sets are the common repeat, so look those up directly before comparing pairs.
  const seenKeys = new Set<string>();

  for (const sentence of sentences) {
    const tokens = sentenceTokens(sentence);
    if (tokens.size < 5) continue;
    const key = [...tokens].sort().join(' ');
    const earlier = seenKeys.has(key) || seen.some((candidate) => isRepeat(candidate, tokens));
    seen.push(tokens);
    seenKeys.add(key);
    if (!earlier) continue;

    let end = sentence.to;
    while (text[end] === ' ') end += 1;
    findings.push(
      makeFinding({
        category: 'redundancy',
        rule: 'repeated-sentence',
        severity: 'warning',
        title: 'Repeated sentence',
        explanation: 'This sentence restates an earlier one. Repetition dilutes the instructions and wastes context.',
        suggestion: sentence.kind === 'prose' ? 'Remove the repeated sentence.' : 'Merge this item with the earlier one.',
        from: sentence.from,
        to: sentence.to,
        fix: sentence.kind === 'prose' ? deletionFix(text, sentence.from, end, 'Remove repeat') : undefined,
      }),
    );
  }
  return findings;
}
