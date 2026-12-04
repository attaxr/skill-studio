import type { TextFix } from './types';

export function replacementFix(text: string, from: number, to: number, insert: string, label: string): TextFix {
  return { from, to, original: text.slice(from, to), insert, label };
}

function startsSentence(text: string, index: number): boolean {
  let cursor = index - 1;
  while (cursor >= 0 && (text[cursor] === ' ' || text[cursor] === '\t')) cursor -= 1;
  return cursor < 0 || /[\n.!?#>*+-]/.test(text[cursor]);
}

/**
 * Removes a phrase. When the phrase opened a sentence, the following word is capitalised
 * so the remaining sentence still reads correctly.
 */
export function deletionFix(text: string, from: number, to: number, label = 'Remove'): TextFix {
  const next = text[to];
  if (next && /[a-z]/.test(next) && startsSentence(text, from)) {
    return { from, to: to + 1, original: text.slice(from, to + 1), insert: next.toUpperCase(), label };
  }
  return { from, to, original: text.slice(from, to), insert: '', label };
}

export function matchCase(source: string, replacement: string): string {
  const first = source.charAt(0);
  const isCapitalised = first !== '' && first === first.toUpperCase() && first !== first.toLowerCase();
  if (!isCapitalised || replacement === '') return replacement;
  return replacement.charAt(0).toUpperCase() + replacement.slice(1);
}
