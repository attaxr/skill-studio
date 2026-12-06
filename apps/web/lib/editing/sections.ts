import type { OutlineItem } from '@/lib/analysis/types';
import type { TextChange } from './changes';

type Direction = 'up' | 'down';

function findSibling(outline: OutlineItem[], index: number, direction: Direction): number | null {
  const level = outline[index].level;
  const step = direction === 'up' ? -1 : 1;
  for (let cursor = index + step; cursor >= 0 && cursor < outline.length; cursor += step) {
    if (outline[cursor].level < level) return null;
    if (outline[cursor].level === level) return cursor;
  }
  return null;
}

function withTrailingNewline(block: string): string {
  return block.endsWith('\n') ? block : `${block}\n`;
}

export function planMoveSection(
  text: string,
  outline: OutlineItem[],
  headingFrom: number,
  direction: Direction,
): TextChange | null {
  const index = outline.findIndex((item) => item.from === headingFrom);
  if (index < 0) return null;
  const siblingIndex = findSibling(outline, index, direction);
  if (siblingIndex === null) return null;

  const current = outline[index];
  const sibling = outline[siblingIndex];
  const [upper, lower] = direction === 'up' ? [sibling, current] : [current, sibling];
  const upperBlock = text.slice(upper.from, upper.sectionTo);
  const lowerBlock = withTrailingNewline(text.slice(lower.from, lower.sectionTo));

  return {
    from: upper.from,
    to: lower.sectionTo,
    original: text.slice(upper.from, lower.sectionTo),
    insert: lowerBlock + upperBlock,
    label: `Moved “${current.title}” ${direction}`,
  };
}

export function planDeleteSection(text: string, outline: OutlineItem[], headingFrom: number): TextChange | null {
  const item = outline.find((candidate) => candidate.from === headingFrom);
  if (!item) return null;
  return {
    from: item.from,
    to: item.sectionTo,
    original: text.slice(item.from, item.sectionTo),
    insert: '',
    label: `Removed “${item.title}”`,
  };
}

export function planAddSection(text: string, title: string): TextChange {
  const cleanTitle = title.replace(/\s+/g, ' ').trim();
  const separator = text.length === 0 ? '' : text.endsWith('\n\n') ? '' : text.endsWith('\n') ? '\n' : '\n\n';
  return {
    from: text.length,
    to: text.length,
    original: '',
    insert: `${separator}## ${cleanTitle}\n\n`,
    label: `Added “${cleanTitle}”`,
  };
}
