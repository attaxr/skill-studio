const MAX_PASSAGE_CHARS = 1200;

/**
 * The passage an AI rewrite should replace for a finding at from–to: its whole line, or its
 * sentence when the line is very long. Returned unchanged when the range already spans lines.
 */
export function passageAround(text: string, from: number, to: number): { from: number; to: number } {
  let start = text.lastIndexOf('\n', from - 1) + 1;
  let end = text.indexOf('\n', to);
  if (end < 0) end = text.length;
  if (end < to) return { from, to };
  if (end - start > MAX_PASSAGE_CHARS) {
    const before = text.slice(start, from).search(/[.!?]\s+(?=[^.!?]*$)/);
    if (before >= 0) start += before + 1;
    const after = text.slice(to, end).search(/[.!?](\s|$)/);
    if (after >= 0) end = to + after + 1;
  }
  while (start < from && /\s/.test(text[start])) start++;
  return { from: start, to: end };
}
