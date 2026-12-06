import { describe, expect, it } from 'vitest';
import { passageAround } from '@/lib/editing/passage';

const passage = (text: string, word: string) => {
  const from = text.indexOf(word);
  const range = passageAround(text, from, from + word.length);
  return text.slice(range.from, range.to);
};

describe('passageAround', () => {
  it('takes the sentence on a single line', () => {
    expect(passage('# Steps\n\nRun the scan. It is run first. Then check.\nNext line.', 'It is')).toBe('It is run first.');
  });

  it('follows a sentence that is hard-wrapped across lines', () => {
    const text = 'Intro line.\n\nThe scan is slow. It is an evidence-gated option, never a\ndefault step: a live host, an open\nport. Next sentence here.\n';
    expect(passage(text, 'It is')).toBe('It is an evidence-gated option, never a\ndefault step: a live host, an open\nport.');
  });

  it('stops at the list item and keeps its marker when the item is one sentence', () => {
    expect(passage('a\n  - It works\n  - Next item.\n', 'It')).toBe('- It works');
  });

  it('does not run into a heading or blank line', () => {
    expect(passage('# Title\nIt is here\n\nOther text.', 'It')).toBe('It is here');
  });

  it('falls back to the flagged range when the sentence is huge', () => {
    const text = `It ${'word '.repeat(400)}end.`;
    expect(passage(text, 'It')).toBe('It');
  });
});
