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
const WORD = /[A-Za-z0-9][A-Za-z0-9'’-]*/g;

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

export function* matchesOf(input: string, pattern: RegExp): Generator<TextMatch> {
  for (const match of input.matchAll(pattern)) {
    const from = match.index ?? 0;
    yield { value: match[0], from, to: from + match[0].length };
  }
}

export function countMatches(input: string, pattern: RegExp): number {
  const flags = pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`;
  return Array.from(input.matchAll(new RegExp(pattern.source, flags))).length;
}

export function lineAt(masked: string, index: number): string {
  const start = index === 0 ? 0 : masked.lastIndexOf('\n', index - 1) + 1;
  const end = masked.indexOf('\n', index);
  return masked.slice(start, end === -1 ? masked.length : end);
}

export function findFrontmatter(text: string): FrontmatterBlock | null {
  const lines = splitLines(text);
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

function blankOut(line: string): string {
  return line.replace(/[^\r]/g, '_');
}

function isFenceClose(line: string, fence: string): boolean {
  const trimmed = line.trim();
  return trimmed.length >= fence.length && trimmed.split('').every((character) => character === fence[0]);
}

/**
 * Returns text of identical length where frontmatter, fenced code, inline code and URLs are replaced
 * with underscores. Offsets stay aligned with the original document.
 */
export function maskNonProse(text: string, frontmatter: FrontmatterBlock | null): string {
  const output: string[] = [];
  let fence: string | null = null;
  for (const line of splitLines(text)) {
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

export function extractOutline(text: string, masked: string): OutlineItem[] {
  const original = splitLines(text);
  const maskedLines = splitLines(masked);
  const headings: Array<Pick<OutlineItem, 'level' | 'title' | 'from' | 'lineEnd'>> = [];

  original.forEach((line, index) => {
    const marker = /^(#{1,6})\s/.exec(maskedLines[index]?.text ?? '');
    if (!marker) return;
    const title = line.text.replace(/^#{1,6}\s+/, '').replace(/\s+#+\s*$/, '').trim();
    headings.push({ level: marker[1].length, title, from: line.start, lineEnd: line.end });
  });

  return headings.map((heading, index) => {
    const bodyFrom = Math.min(text.length, heading.lineEnd + 1);
    const next = headings[index + 1];
    const sibling = headings.slice(index + 1).find((candidate) => candidate.level <= heading.level);
    return {
      ...heading,
      bodyFrom,
      bodyTo: next ? next.from : text.length,
      sectionTo: sibling ? sibling.from : text.length,
    };
  });
}

export function extractSentences(masked: string): Sentence[] {
  const sentences: Sentence[] = [];
  for (const line of splitLines(masked)) {
    if (line.text.trim() === '' || /^\s*#{1,6}\s/.test(line.text) || /^\s*\|/.test(line.text)) continue;
    const marker = /^\s*(?:[-*+]|\d+[.)])\s+/.exec(line.text);
    const contentStart = marker ? marker[0].length : line.text.search(/\S/);
    const kind = marker ? 'list' : 'prose';
    const body = line.text.slice(contentStart);
    for (const match of body.matchAll(/[^.!?]+[.!?]*/g)) {
      const raw = match[0];
      const trimmed = raw.trim();
      if (!/[A-Za-z0-9]/.test(trimmed)) continue;
      const from = line.start + contentStart + (match.index ?? 0) + (raw.length - raw.trimStart().length);
      sentences.push({ from, to: from + trimmed.length, text: trimmed, kind });
    }
  }
  return sentences;
}

export function countWords(masked: string): number {
  return masked.match(WORD)?.length ?? 0;
}

export function buildDocumentModel(text: string, folderName: string): DocumentModel {
  const frontmatter = findFrontmatter(text);
  const masked = maskNonProse(text, frontmatter);
  return {
    text,
    masked,
    frontmatter,
    outline: extractOutline(text, masked),
    sentences: extractSentences(masked),
    words: countWords(masked),
    folderName,
  };
}

export function outlineOf(text: string): OutlineItem[] {
  return buildDocumentModel(text, '').outline;
}

export function contentTokens(text: string): Set<string> {
  const tokens = new Set<string>();
  for (const word of text.toLowerCase().match(/[a-z]{3,}/g) ?? []) {
    if (STOPWORDS.has(word)) continue;
    tokens.add(word.length > 4 && word.endsWith('s') ? word.slice(0, -1) : word);
  }
  return tokens;
}

export function similarity(a: Set<string>, b: Set<string>): number {
  let shared = 0;
  for (const token of a) if (b.has(token)) shared += 1;
  const union = a.size + b.size - shared;
  return union === 0 ? 0 : shared / union;
}

export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
