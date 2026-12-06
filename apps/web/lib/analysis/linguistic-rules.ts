import { makeFinding, matchesOf, type DocumentModel } from './document';
import type { Finding } from './types';

const PASSIVE_PATTERN =
  /\b(?:am|is|are|was|were|be|been|being)\s+(?:(?:not|also|often|usually|always|never|still|only|typically)\s+)?([a-z]+(?:ed|en))\b/gi;

const ADJECTIVAL_PARTICIPLES: ReadonlySet<string> = new Set([
  'based',
  'used',
  'required',
  'related',
  'supported',
  'designed',
  'included',
  'allowed',
  'needed',
  'expected',
  'given',
  'located',
  'provided',
  'optional',
  'enabled',
  'disabled',
  'specified',
  'recommended',
  'intended',
  'limited',
  'described',
  'listed',
  'shared',
  'known',
  'finished',
  'connected',
  'interested',
  'excited',
  'open',
  'closed',
  'done',
]);

const PASSIVE_SHARE_FLOOR = 0.3;
const MIN_PROSE_SENTENCES = 6;

const WORD_PATTERN = /\b[a-z][a-z-]{4,}\b/gi;
const STOP_WORDS: ReadonlySet<string> = new Set([
  'about', 'after', 'again', 'against', 'their', 'there', 'these', 'those', 'where', 'which', 'while',
  'would', 'should', 'could', 'being', 'other', 'every', 'between', 'through', 'because', 'before', 'others',
  'without', 'within', 'during', 'under', 'using', 'always', 'never', 'first', 'make', 'makes', 'also',
  'only', 'into', 'from', 'that', 'this', 'with', 'have', 'will', 'when', 'then', 'than', 'them', 'they',
  'your', 'yours', 'each', 'such', 'more', 'most', 'some', 'very', 'must', 'does', 'done', 'need', 'needs',
  'want', 'just', 'like', 'even', 'both', 'many', 'much', 'agent', 'agents', 'skill', 'skills', 'output',
  'input', 'users', 'user', 'files', 'file', 'tasks', 'task', 'steps', 'step', 'sections', 'section',
  'values', 'value',
]);
const REPEAT_FLOOR = 8;
const REPEAT_SHARE_FLOOR = 0.04;

function isPassiveSentence(text: string): boolean {
  for (const match of text.matchAll(PASSIVE_PATTERN)) {
    if (!ADJECTIVAL_PARTICIPLES.has(match[1].toLowerCase())) return true;
  }
  return false;
}

function passiveVoiceFindings(model: DocumentModel): Finding[] {
  const prose = model.sentences.filter((sentence) => sentence.kind === 'prose');
  if (prose.length < MIN_PROSE_SENTENCES) return [];

  const passive = prose.filter((sentence) => isPassiveSentence(sentence.text)).length;
  if (passive / prose.length < PASSIVE_SHARE_FLOOR) return [];

  return [
    {
      ...makeFinding({
        category: 'style',
        rule: 'passive-voice',
        severity: 'suggestion',
        title: `Passive voice in ${passive} of ${prose.length} sentences`,
        explanation:
          'Passive sentences leave out who performs the action. Agents follow direct instructions more reliably.',
        suggestion: 'Name the actor first, for example “Run the linter” instead of “The linter should be run”.',
      }),
      kind: 'subjective',
      confidence: 'medium',
    },
  ];
}

function repeatedVocabularyFindings(model: DocumentModel): Finding[] {
  const counts = new Map<string, number>();
  let total = 0;
  // Lower-case the text once instead of every word. WORD_PATTERN ignores case, so the matches are the same.
  for (const { value: word } of matchesOf(model.masked.toLowerCase(), WORD_PATTERN)) {
    if (STOP_WORDS.has(word)) continue;
    counts.set(word, (counts.get(word) ?? 0) + 1);
    total += 1;
  }

  let top: [string, number] | null = null;
  for (const entry of counts) {
    if (!top || entry[1] > top[1]) top = entry;
  }
  if (!top || top[1] < REPEAT_FLOOR || top[1] / total < REPEAT_SHARE_FLOOR) return [];

  const [word, occurrences] = top;
  return [
    {
      ...makeFinding({
        category: 'style',
        rule: 'repeated-vocabulary',
        severity: 'suggestion',
        title: `“${word}” appears ${occurrences} times`,
        explanation: 'Heavy repetition of one word can make a passage feel padded.',
        suggestion:
          'Keep the term if it names one concept consistently. Otherwise vary the wording.',
      }),
      kind: 'subjective',
      confidence: 'low',
    },
  ];
}

export function analyzeLinguistics(model: DocumentModel): Finding[] {
  return [...passiveVoiceFindings(model), ...repeatedVocabularyFindings(model)];
}
