const MAX_PASSAGE_CHARS = 1200;
// A line that starts its own block: blank, heading, list item, quote, table row or code fence.
const BLOCK_START = /^\s*(?:$|#{1,6}\s|[-*+]\s|\d+[.)]\s|>|\||```|~~~)/;

function lineStartOf(text: string, index: number): number {
  return text.lastIndexOf('\n', index - 1) + 1;
}

function lineEndOf(text: string, index: number): number {
  const end = text.indexOf('\n', index);
  return end < 0 ? text.length : end;
}

/** The paragraph or list item around from–to, following hard-wrapped lines. */
function blockAround(text: string, from: number, to: number): { start: number; end: number } {
  let start = lineStartOf(text, from);
  while (start > 0 && !BLOCK_START.test(text.slice(start, lineEndOf(text, start)))) {
    const previous = lineStartOf(text, start - 1);
    const line = text.slice(previous, start - 1);
    if (/^\s*$/.test(line) || /^\s*(```|~~~|\||#{1,6}\s)/.test(line)) break;
    start = previous;
  }
  let end = lineEndOf(text, to);
  while (end < text.length) {
    const nextEnd = lineEndOf(text, end + 1);
    if (BLOCK_START.test(text.slice(end + 1, nextEnd))) break;
    end = nextEnd;
  }
  return { start, end };
}

/**
 * The passage an AI rewrite should replace for a finding at from–to: the whole sentence around it,
 * even when the sentence is hard-wrapped across lines, and never past its paragraph or list item.
 */
export function passageAround(text: string, from: number, to: number): { from: number; to: number } {
  const block = blockAround(text, from, to);
  let start = block.start;
  const before = text.slice(block.start, from);
  const lastStop = before.search(/[.!?]["”')\]]*\s+(?=[^.!?]*$)/);
  if (lastStop >= 0) start = block.start + lastStop + before.slice(lastStop).search(/\s/);
  let end = block.end;
  const after = text.slice(to, block.end).search(/[.!?]["”')\]]*(?=\s|$)/);
  if (after >= 0) end = to + after + text.slice(to + after).match(/^[.!?]["”')\]]*/)![0].length;
  while (start < from && /\s/.test(text[start])) start++;
  if (end - start > MAX_PASSAGE_CHARS) return { from, to };
  return { from: start, to: Math.max(end, to) };
}
