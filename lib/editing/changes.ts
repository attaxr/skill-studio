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
