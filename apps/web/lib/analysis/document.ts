import type { Finding, OutlineItem } from './types';

export interface Line {
  text: string;
  start: number;
  end: number;
}

export interface FrontmatterBlock {
  from: number;
  to: number;
  yamlFrom: number;
  yamlTo: number;
  closed: boolean;
}

export interface Sentence {
  from: number;
  to: number;
  text: string;
  kind: 'prose' | 'list';
}

export interface DocumentModel {
  text: string;
  masked: string;
  frontmatter: FrontmatterBlock | null;
  outline: OutlineItem[];
  sentences: Sentence[];
  words: number;
  folderName: string;
}

export interface TextMatch {
  value: string;
  from: number;
  to: number;
}

const NON_PROSE_INLINE = /`[^`\n]+`|https?:\/\/[^\s)<>\]]+/g;
const FENCE_OPEN = /^\s*(`{3,}|~{3,})/;

const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'your', 'you', 'are', 'can', 'will', 'should', 'must',
  'into', 'when', 'then', 'than', 'they', 'them', 'their', 'have', 'has', 'not', 'but', 'use', 'all', 'any',
  'each', 'such', 'also', 'only', 'more', 'most', 'been', 'being', 'were', 'what', 'which', 'where', 'while',
  'about', 'after', 'before', 'over', 'under', 'just', 'like', 'make', 'sure', 'one', 'its', 'is', 'to', 'of',
]);

export function splitLines(text: string): Line[] {
  const lines: Line[] = [];
  let start = 0;
  for (;;) {
    const newline = text.indexOf('\n', start);
    const end = newline === -1 ? text.length : newline;
    lines.push({ text: text.slice(start, end), start, end });
    if (newline === -1) break;
    start = newline + 1;
  }
  return lines;
}

export function makeFinding(finding: Omit<Finding, 'id'>): Finding {
  return { ...finding, id: '' };
}

/**
 * Every match of a global pattern. Unlike matchAll it does not clone the pattern on each call. It sets
 * lastIndex before each exec and resets it to 0 straight after, so nested use of the same pattern is safe.
 */
export function* matchesOf(input: string, pattern: RegExp): Generator<TextMatch> {
  if (!pattern.global) throw new TypeError('matchesOf needs a global pattern');
  let position = 0;
  while (position <= input.length) {
    pattern.lastIndex = position;
    const match = pattern.exec(input);
    pattern.lastIndex = 0;
    if (!match) return;
    const from = match.index;
    const to = from + match[0].length;
    position = to === from ? to + 1 : to;
    yield { value: match[0], from, to };
  }
}

/** Counts the matches of a global pattern without building an array of them. */
export function countMatches(input: string, pattern: RegExp): number {
  if (!pattern.global) throw new TypeError('countMatches needs a global pattern');
  let count = 0;
  let position = 0;
  while (position <= input.length) {
    pattern.lastIndex = position;
    const match = pattern.exec(input);
    if (!match) break;
    count += 1;
    position = match.index + (match[0].length || 1);
  }
  pattern.lastIndex = 0;
  return count;
}

export function lineAt(masked: string, index: number): string {
  const start = index === 0 ? 0 : masked.lastIndexOf('\n', index - 1) + 1;
  const end = masked.indexOf('\n', index);
  return masked.slice(start, end === -1 ? masked.length : end);
}

function findFrontmatter(text: string, lines: readonly Line[]): FrontmatterBlock | null {
  if (lines[0]?.text.trimEnd() !== '---') return null;
  const closing = lines.findIndex((line, index) => index > 0 && line.text.trimEnd() === '---');
  if (closing === -1) {
    return { from: 0, to: text.length, yamlFrom: lines[1]?.start ?? text.length, yamlTo: text.length, closed: false };
  }
  const yamlFrom = lines[1].start;
  return {
    from: 0,
    to: lines[closing].end,
    yamlFrom,
    yamlTo: Math.max(yamlFrom, lines[closing].start - 1),
    closed: true,
  };
}

const NOT_CR = /[^\r]/g;

function blankOut(line: string): string {
  return line.replace(NOT_CR, '_');
}

function isFenceClose(line: string, fence: string): boolean {
  const trimmed = line.trim();
  if (trimmed.length < fence.length) return false;
  for (let index = 0; index < trimmed.length; index += 1) if (trimmed[index] !== fence[0]) return false;
  return true;
}

/**
 * Returns text of identical length where frontmatter, fenced code, inline code and URLs are replaced
 * with underscores. Offsets stay aligned with the original document.
 */
function maskNonProse(lines: readonly Line[], frontmatter: FrontmatterBlock | null): string {
  const output: string[] = [];
  let fence: string | null = null;
  for (const line of lines) {
    if (frontmatter && line.start < frontmatter.to) {
      output.push(blankOut(line.text));
      continue;
    }
    if (fence) {
      if (isFenceClose(line.text, fence)) fence = null;
      output.push(blankOut(line.text));
      continue;
    }
    const open = FENCE_OPEN.exec(line.text);
    if (open) {
      fence = open[1];
      output.push(blankOut(line.text));
      continue;
    }
    output.push(line.text.replace(NON_PROSE_INLINE, (match) => '_'.repeat(match.length)));
  }
  return output.join('\n');
}

const HEADING_MARKER = /^(#{1,6})\s/;

function extractOutline(text: string, original: readonly Line[], maskedLines: readonly Line[]): OutlineItem[] {
  const headings: Array<Pick<OutlineItem, 'level' | 'title' | 'from' | 'lineEnd'>> = [];

  original.forEach((line, index) => {
    const marker = HEADING_MARKER.exec(maskedLines[index]?.text ?? '');
    if (!marker) return;
    const title = line.text.replace(/^#{1,6}\s+/, '').replace(/\s+#+\s*$/, '').trim();
    headings.push({ level: marker[1].length, title, from: line.start, lineEnd: line.end });
  });

  return headings.map((heading, index) => {
    const bodyFrom = Math.min(text.length, heading.lineEnd + 1);
    const next = headings[index + 1];
    let sibling: (typeof headings)[number] | undefined;
    for (let later = index + 1; later < headings.length && !sibling; later += 1) {
      if (headings[later].level <= heading.level) sibling = headings[later];
    }
    return {
      ...heading,
      bodyFrom,
      bodyTo: next ? next.from : text.length,
      sectionTo: sibling ? sibling.from : text.length,
    };
  });
}

const SKIPPED_LINE = /^\s*(?:#{1,6}\s|\||$)/;
const LIST_MARKER = /^\s*(?:[-*+]|\d+[.)])\s+/;
const FIRST_NON_SPACE = /\S/;
const SENTENCE_PART = /[^.!?]+[.!?]*/g;
const ALPHANUMERIC = /[A-Za-z0-9]/;

function extractSentences(maskedLines: readonly Line[]): Sentence[] {
  const sentences: Sentence[] = [];
  for (const line of maskedLines) {
    if (SKIPPED_LINE.test(line.text)) continue;
    const marker = LIST_MARKER.exec(line.text);
    const contentStart = marker ? marker[0].length : line.text.search(FIRST_NON_SPACE);
    const kind = marker ? 'list' : 'prose';
    const body = line.text.slice(contentStart);
    for (const match of matchesOf(body, SENTENCE_PART)) {
      const raw = match.value;
      const trimmed = raw.trim();
      if (!ALPHANUMERIC.test(trimmed)) continue;
      const from = line.start + contentStart + match.from + (raw.length - raw.trimStart().length);
      sentences.push({ from, to: from + trimmed.length, text: trimmed, kind });
    }
  }
  return sentences;
}

const isAsciiAlphanumeric = (code: number) =>
  (code >= 97 && code <= 122) || (code >= 65 && code <= 90) || (code >= 48 && code <= 57);

/**
 * Counts the matches of /[A-Za-z0-9][A-Za-z0-9'’-]*\/g by scanning char codes. This runs on the
 * whole document and on every sentence, so it avoids a regex call and a result array per word.
 */
export function countWords(masked: string): number {
  let count = 0;
  let inWord = false;
  for (let index = 0; index < masked.length; index += 1) {
    const code = masked.charCodeAt(index);
    if (isAsciiAlphanumeric(code)) {
      if (!inWord) count += 1;
      inWord = true;
    } else if (!(inWord && (code === 39 || code === 8217 || code === 45))) {
      // ' ’ - continue a word but cannot start one.
      inWord = false;
    }
  }
  return count;
}

export function buildDocumentModel(text: string, folderName: string): DocumentModel {
  const lines = splitLines(text);
  const frontmatter = findFrontmatter(text, lines);
  const masked = maskNonProse(lines, frontmatter);
  const maskedLines = splitLines(masked);
  return {
    text,
    masked,
    frontmatter,
    outline: extractOutline(text, lines, maskedLines),
    sentences: extractSentences(maskedLines),
    words: countWords(masked),
    folderName,
  };
}

const TOKEN = /[a-z]{3,}/g;

export function contentTokens(text: string): Set<string> {
  const tokens = new Set<string>();
  for (const { value: word } of matchesOf(text.toLowerCase(), TOKEN)) {
    if (STOPWORDS.has(word)) continue;
    tokens.add(word.length > 4 && word.endsWith('s') ? word.slice(0, -1) : word);
  }
  return tokens;
}

// Several rules compare the same sentences. The WeakMap frees each entry with its sentence.
const sentenceTokenCache = new WeakMap<Sentence, Set<string>>();

/** contentTokens for a model sentence, computed once per sentence. Treat the result as read-only. */
export function sentenceTokens(sentence: Sentence): ReadonlySet<string> {
  let tokens = sentenceTokenCache.get(sentence);
  if (!tokens) {
    tokens = contentTokens(sentence.text);
    sentenceTokenCache.set(sentence, tokens);
  }
  return tokens;
}

export function similarity(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  let shared = 0;
  // Walk the smaller set and probe the larger one.
  const small = a.size <= b.size ? a : b;
  const large = small === a ? b : a;
  for (const token of small) if (large.has(token)) shared += 1;
  const union = a.size + b.size - shared;
  return union === 0 ? 0 : shared / union;
}

export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
