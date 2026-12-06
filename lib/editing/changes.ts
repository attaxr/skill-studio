import type { EditorView } from '@codemirror/view';

export interface TextChange {
  from: number;
  to: number;
  original: string;
  insert: string;
  label: string;
}

export type ApplyResult = { status: 'applied'; count: number } | { status: 'stale' };

/**
 * Applies changes only when every original slice still matches the document, so a proposal
 * prepared against an older analysis can never overwrite text the user has since changed.
 */
export function applyTextChanges(view: EditorView, changes: TextChange[], userEvent = 'input.skill-studio'): ApplyResult {
  const ordered = [...changes].sort((a, b) => a.from - b.from || a.to - b.to);
  for (const change of ordered) {
    if (view.state.sliceDoc(change.from, change.to) !== change.original) return { status: 'stale' };
  }

  const accepted: TextChange[] = [];
  let cursor = -1;
  for (const change of ordered) {
    if (change.from < cursor) continue;
    accepted.push(change);
    cursor = change.to;
  }

  if (accepted.length > 0) {
    view.dispatch({
      changes: accepted.map(({ from, to, insert }) => ({ from, to, insert })),
      userEvent,
    });
  }
  return { status: 'applied', count: accepted.length };
}

const WORD = /[\p{L}\p{N}_]/u;
const isWordAt = (text: string, index: number) => index >= 0 && index < text.length && WORD.test(text[index]);

/**
 * An AI rewrite often repeats words that sit just outside the passage it replaces, which would leave them
 * in the text twice. Drops that overlap when it is made of whole words.
 */
export function trimOverlap(text: string, from: number, to: number, insert: string): string {
  let start = 0;
  for (let length = Math.min(insert.length, from); length > 0; length--) {
    const overlap = text.slice(from - length, from);
    if (
      WORD.test(overlap) &&
      insert.startsWith(overlap) &&
      !(isWordAt(text, from - length - 1) && isWordAt(text, from - length)) &&
      !(isWordAt(insert, length - 1) && isWordAt(insert, length))
    ) {
      start = length;
      break;
    }
  }
  let end = insert.length;
  for (let length = Math.min(insert.length - start, text.length - to); length > 0; length--) {
    const overlap = text.slice(to, to + length);
    if (
      WORD.test(overlap) &&
      insert.endsWith(overlap) &&
      !(isWordAt(text, to + length - 1) && isWordAt(text, to + length)) &&
      !(isWordAt(insert, insert.length - length - 1) && isWordAt(insert, insert.length - length))
    ) {
      end = insert.length - length;
      break;
    }
  }
  const trimmed = insert.slice(start, end);
  return trimmed.trim() === '' ? insert : trimmed;
}

/** The same rules as applyTextChanges, on a plain string: stale and overlapping changes are skipped. */
export function applyChangesToText(
  text: string,
  changes: readonly TextChange[],
): { text: string; count: number; applied: TextChange[] } {
  const ordered = [...changes].sort((a, b) => a.from - b.from || a.to - b.to);
  const accepted: TextChange[] = [];
  let cursor = -1;
  for (const change of ordered) {
    if (change.from < cursor || text.slice(change.from, change.to) !== change.original) continue;
    accepted.push(change);
    cursor = change.to;
  }
  let result = text;
  for (const change of [...accepted].reverse()) result = result.slice(0, change.from) + change.insert + result.slice(change.to);
  return { text: result, count: accepted.length, applied: accepted };
}
