import { makeFinding, type DocumentModel, type Sentence } from './document';
import { matchCase, replacementFix } from './fixes';
import type { Finding } from './types';

const isVowel = (code: number) =>
  code === 97 || code === 101 || code === 105 || code === 111 || code === 117 || code === 121; // a e i o u y

/**
 * Counts syllables with the vowel-group heuristic used by most readability tools:
 * each vowel run is one syllable, minus a silent final "e", plus one for a consonant + "le" ending.
 * It reads ASCII letters by char code (case-folded) and skips everything else, so it allocates nothing.
 */
export function countSyllables(word: string): number {
  return syllablesIn(word, 0, word.length);
}

/** countSyllables for text[start, end), so callers can count a word without slicing it out. */
function syllablesIn(text: string, start: number, end: number): number {
  let letters = 0;
  let groups = 0;
  let inGroup = false;
  // The last three letters, newest first.
  let last = 0;
  let second = 0;
  let third = 0;
  for (let index = start; index < end; index += 1) {
    let code = text.charCodeAt(index);
    if (code >= 65 && code <= 90) code += 32;
    else if (code < 97 || code > 122) continue;
    letters += 1;
    const vowel = isVowel(code);
    if (vowel && !inGroup) groups += 1;
    inGroup = vowel;
    third = second;
    second = last;
    last = code;
  }
  if (letters === 0) return 0;
  if (letters <= 3) return 1;
  let count = groups;
  // Silent final "e" (/[^aeiouy]e$/), except a consonant + "le" ending (/[^aeiouy]le$/).
  if (last === 101 && !isVowel(second) && !(second === 108 && !isVowel(third))) count -= 1;
  // Silent "-ed" (/[^aeiouy]ed$/), except after t or d (/[td]ed$/).
  if (last === 100 && second === 101 && !isVowel(third) && third !== 116 && third !== 100) count -= 1;
  return Math.max(1, count);
}

export interface Readability {
  /** Flesch–Kincaid grade level: roughly the US school grade needed to follow the text. */
  grade: number;
  /** Flesch reading ease: 0–100, higher is easier. */
  ease: number;
  wordsPerSentence: number;
  syllablesPerWord: number;
}

const isAsciiLetter = (code: number) => (code >= 97 && code <= 122) || (code >= 65 && code <= 90);

interface SentenceCounts {
  words: number;
  syllables: number;
}

// measureReadability runs over all sentences and again over the prose ones, so each sentence is counted once.
const countsCache = new WeakMap<Sentence, SentenceCounts>();

/**
 * Words (/[A-Za-z][A-Za-z'’-]*\/g) and their syllables in one sentence, found by scanning char codes.
 * A word starts with a letter, so masked text (underscores) never counts.
 */
function sentenceCounts(sentence: Sentence): SentenceCounts {
  const cached = countsCache.get(sentence);
  if (cached) return cached;
  const { text } = sentence;
  let words = 0;
  let syllables = 0;
  let wordStart = -1;
  for (let index = 0; index <= text.length; index += 1) {
    const code = index < text.length ? text.charCodeAt(index) : 0;
    if (wordStart >= 0) {
      // ' ’ - continue a word but cannot start one.
      if (isAsciiLetter(code) || code === 39 || code === 8217 || code === 45) continue;
      words += 1;
      syllables += syllablesIn(text, wordStart, index);
      wordStart = -1;
    }
    if (isAsciiLetter(code)) wordStart = index;
  }
  const counts = { words, syllables };
  countsCache.set(sentence, counts);
  return counts;
}

export function measureReadability(sentences: readonly Sentence[]): Readability | null {
  let words = 0;
  let syllables = 0;
  for (const sentence of sentences) {
    const counts = sentenceCounts(sentence);
    words += counts.words;
    syllables += counts.syllables;
  }
  if (sentences.length === 0 || words === 0) return null;
  const wordsPerSentence = words / sentences.length;
  const syllablesPerWord = syllables / words;
  const round = (value: number) => Math.round(value * 10) / 10;
  return {
    grade: round(Math.max(0, 0.39 * wordsPerSentence + 11.8 * syllablesPerWord - 15.59)),
    ease: round(Math.min(100, Math.max(0, 206.835 - 1.015 * wordsPerSentence - 84.6 * syllablesPerWord))),
    wordsPerSentence: round(wordsPerSentence),
    syllablesPerWord: Math.round(syllablesPerWord * 100) / 100,
  };
}

const HARD_GRADE = 14;
const MIN_READABILITY_SENTENCES = 5;

function readabilityFindings(model: DocumentModel): Finding[] {
  const prose = model.sentences.filter((sentence) => sentence.kind === 'prose');
  if (prose.length < MIN_READABILITY_SENTENCES) return [];
  const score = measureReadability(prose);
  if (!score || score.grade < HARD_GRADE) return [];
  return [
    {
      ...makeFinding({
        category: 'clarity',
        rule: 'readability',
        severity: 'suggestion',
        title: `Hard to read: grade ${score.grade}`,
        explanation: `The prose averages ${score.wordsPerSentence} words per sentence and ${score.syllablesPerWord} syllables per word (Flesch–Kincaid). Dense text is easier for an agent to misapply.`,
        suggestion: 'Split long sentences and prefer short, common words. Aim for grade 12 or lower.',
      }),
      kind: 'subjective',
      confidence: 'medium',
    },
  ];
}

const ACTOR_MODAL =
  /^(?:(?:the|an?|your)\s+(?:agent|assistant|model|ai|llm|claude)|you)\s+(?:should|must|will|shall|need\s+to|needs\s+to|has\s+to|have\s+to|is\s+to|are\s+to)\s+(?:always\s+|first\s+|then\s+|also\s+)?([a-z][a-z-]*)/i;

/**
 * Agents follow imperative steps ("Run the tests") more reliably than described ones
 * ("The agent should run the tests"). Rewrites list items to the imperative mood.
 */
function imperativeFindings(model: DocumentModel): Finding[] {
  const findings: Finding[] = [];
  for (const sentence of model.sentences) {
    if (sentence.kind !== 'list') continue;
    const match = ACTOR_MODAL.exec(sentence.text);
    if (!match) continue;
    const verb = match[1];
    const verbFrom = sentence.from + match[0].length - verb.length;
    const prefixFrom = sentence.from;
    findings.push({
      ...makeFinding({
        category: 'instructions',
        rule: 'non-imperative',
        severity: 'suggestion',
        title: 'Write the step as a command',
        explanation: 'Steps that describe what the agent “should” do are weaker than direct commands, and add words.',
        suggestion: `Start the step with the verb “${verb}”.`,
        from: sentence.from,
        to: sentence.to,
        fix: replacementFix(
          model.text,
          prefixFrom,
          verbFrom + verb.length,
          verb.charAt(0).toUpperCase() + verb.slice(1),
          'Rewrite as a command',
        ),
      }),
      kind: 'subjective',
      confidence: 'high',
    });
  }
  return findings;
}

const NOMINALISATIONS: Record<string, string> = {
  analysis: 'analyze',
  assessment: 'assess',
  calculation: 'calculate',
  comparison: 'compare',
  creation: 'create',
  decision: 'decide',
  determination: 'determine',
  estimation: 'estimate',
  evaluation: 'evaluate',
  examination: 'examine',
  implementation: 'implement',
  inspection: 'inspect',
  investigation: 'investigate',
  measurement: 'measure',
  modification: 'modify',
  review: 'review',
  revision: 'revise',
  search: 'search',
  selection: 'select',
  summary: 'summarize',
  translation: 'translate',
  update: 'update',
  validation: 'validate',
  verification: 'verify',
  check: 'check',
  adjustment: 'adjust',
};

const LIGHT_VERB_PHRASE = new RegExp(
  `\\b(?:perform|performs|conduct|conducts|carry out|carries out|make|makes|do|does|undertake|undertakes|execute|executes|run|runs)\\s+(?:an?|the)\\s+(?:(?:quick|full|thorough|careful|detailed|brief|final|initial)\\s+)?(${Object.keys(NOMINALISATIONS).join('|')})\\s+of\\b`,
  'gi',
);

/** "perform an analysis of" → "analyze": a light verb plus a nominalised verb hides the action. */
function nominalisationFindings(model: DocumentModel): Finding[] {
  const findings: Finding[] = [];
  for (const match of model.masked.matchAll(LIGHT_VERB_PHRASE)) {
    const from = match.index ?? 0;
    const to = from + match[0].length;
    const verb = matchCase(match[0], NOMINALISATIONS[match[1].toLowerCase()]);
    findings.push({
      ...makeFinding({
        category: 'clarity',
        rule: 'nominalization',
        severity: 'suggestion',
        title: `Use the verb “${verb.toLowerCase()}”`,
        explanation: `“${match[0]}” hides the action inside a noun. The verb is shorter and more direct.`,
        suggestion: `Replace it with “${verb}”.`,
        from,
        to,
        fix: replacementFix(model.text, from, to, verb, `Use “${verb}”`),
      }),
      kind: 'subjective',
      confidence: 'high',
    });
  }
  return findings;
}

const VAGUE_OPENER = /^(this|that|these|it)\s+(is|are|was|means|ensures|allows|helps|makes|will|can|should|lets|keeps)\b/i;
const MAX_VAGUE_REFERENCES = 5;

/** A sentence that opens with a bare "This is…" leaves the agent to guess what "this" refers to. */
function vagueReferenceFindings(model: DocumentModel): Finding[] {
  const findings: Finding[] = [];
  for (const sentence of model.sentences) {
    if (findings.length >= MAX_VAGUE_REFERENCES) break;
    const match = VAGUE_OPENER.exec(sentence.text);
    if (!match) continue;
    findings.push({
      ...makeFinding({
        category: 'clarity',
        rule: 'vague-reference',
        severity: 'suggestion',
        title: `Unclear “${match[1]}”`,
        explanation: `A sentence that opens with a bare “${match[1]}” makes the reader guess what it refers to.`,
        suggestion: `Replace “${match[1]}” with the noun it refers to, like “${match[1].toLowerCase() === 'it' ? 'The scan' : `${match[1]} step`}”.`,
        from: sentence.from,
        to: sentence.from + match[1].length,
      }),
      kind: 'subjective',
      confidence: 'medium',
    });
  }
  return findings;
}

const SINGULAR_TO_PLURAL: Record<string, string> = { is: 'are', was: 'were', has: 'have', does: 'do' };
const PLURAL_TO_SINGULAR: Record<string, string> = { are: 'is', were: 'was', have: 'has', do: 'does' };
const UNCOUNTABLE = new Set(['data', 'news', 'series', 'species', 'information', 'status', 'analysis', 'process', 'access', 'class', 'address', 'business', 'success', 'progress']);

const SINGULAR_SUBJECT = /\b(this|that|each|every|one|a|an)\s+([a-z]+)\s+(are|were|have|do)\b/gi;
const PLURAL_SUBJECT = /\b(these|those|several|many|both|two|three|four|five|multiple)\s+([a-z]+s)\s+(is|was|has|does)\b/gi;

// After a preposition the noun phrase is an object ("findings on one endpoint are"); after an auxiliary it is a question ("would a reviewer do").
const NOT_SUBJECT_BEFORE = new Set(['on', 'in', 'of', 'for', 'at', 'to', 'from', 'with', 'by', 'per', 'across', 'about', 'into', 'than', 'would', 'could', 'should', 'will', 'can', 'may', 'might', 'must', 'does', 'did', 'do', 'is', 'are', 'was', 'were', 'has', 'have']);

function startsSubject(text: string, index: number): boolean {
  const previous = /([A-Za-z]+)[ 	]*$/.exec(text.slice(Math.max(0, index - 24), index))?.[1];
  return !previous || !NOT_SUBJECT_BEFORE.has(previous.toLowerCase());
}

/** Determiner-driven subject–verb agreement: the determiner fixes the subject's number. */
function agreementFindings(model: DocumentModel): Finding[] {
  const findings: Finding[] = [];
  const add = (match: RegExpMatchArray, replacement: string) => {
    const verb = match[3];
    const to = (match.index ?? 0) + match[0].length;
    const from = to - verb.length;
    findings.push({
      ...makeFinding({
        category: 'grammar',
        rule: 'agreement',
        severity: 'warning',
        title: `“${match[1]} ${match[2]}” needs “${replacement}”`,
        explanation: `The subject “${match[1]} ${match[2]}” is ${replacement === 'is' || replacement === 'was' || replacement === 'has' || replacement === 'does' ? 'singular' : 'plural'}, so the verb must agree with it.`,
        suggestion: `Change “${verb}” to “${replacement}”.`,
        from: match.index ?? 0,
        to,
        fix: replacementFix(model.text, from, to, matchCase(verb, replacement), `Use “${replacement}”`),
      }),
      kind: 'objective',
      confidence: 'medium',
    });
  };

  for (const match of model.masked.matchAll(SINGULAR_SUBJECT)) {
    if (!startsSubject(model.masked, match.index ?? 0)) continue;
    const noun = match[2].toLowerCase();
    if (noun.endsWith('s') && !UNCOUNTABLE.has(noun)) continue;
    if (['of', 'or', 'and', 'way', 'time'].includes(noun)) continue;
    add(match, PLURAL_TO_SINGULAR[match[3].toLowerCase()]);
  }
  for (const match of model.masked.matchAll(PLURAL_SUBJECT)) {
    if (!startsSubject(model.masked, match.index ?? 0)) continue;
    if (UNCOUNTABLE.has(match[2].toLowerCase()) || match[2].toLowerCase().endsWith('ss')) continue;
    add(match, SINGULAR_TO_PLURAL[match[3].toLowerCase()]);
  }
  return findings;
}

const NORMATIVE = /\b(MUST|SHOULD|MAY|must|should|may)\b/g;
const MIN_EACH_CASE = 2;

/** RFC 2119 keywords: mixing "MUST" and "must" leaves the agent unsure whether lowercase ones are binding. */
function modalConsistencyFindings(model: DocumentModel): Finding[] {
  let upper = 0;
  let lower = 0;
  for (const match of model.masked.matchAll(NORMATIVE)) {
    if (match[1] === match[1].toUpperCase()) upper += 1;
    else lower += 1;
  }
  if (upper < MIN_EACH_CASE || lower < MIN_EACH_CASE) return [];
  return [
    {
      ...makeFinding({
        category: 'style',
        rule: 'modal-consistency',
        severity: 'suggestion',
        title: `Mixed “MUST” (${upper}) and “must” (${lower})`,
        explanation:
          'Uppercase requirement words read as strict RFC 2119 rules. Mixing cases leaves it unclear whether the lowercase ones are binding.',
        suggestion: 'Pick one style for requirement words and use it throughout.',
      }),
      kind: 'subjective',
      confidence: 'medium',
    },
  ];
}

export function analyzeComputational(model: DocumentModel): Finding[] {
  return [
    ...readabilityFindings(model),
    ...imperativeFindings(model),
    ...nominalisationFindings(model),
    ...vagueReferenceFindings(model),
    ...agreementFindings(model),
    ...modalConsistencyFindings(model),
  ];
}
