import { describe, expect, it } from 'vitest';
import { passageAround } from './passage';

describe('passageAround', () => {
  it('expands a word to its whole line', () => {
    const text = '# Steps\n\nIt is run first. Then check.\nNext line.';
    const from = text.indexOf('It');
    expect(text.slice(...Object.values(passageAround(text, from, from + 2)) as [number, number])).toBe('It is run first. Then check.');
  });

  it('keeps list markers out of the leading whitespace trim only', () => {
    const text = 'a\n  - It works.\n';
    const from = text.indexOf('It');
    const range = passageAround(text, from, from + 2);
    expect(text.slice(range.from, range.to)).toBe('- It works.');
  });

  it('narrows a very long line to the sentence', () => {
    const filler = 'Word '.repeat(300);
    const text = `${filler}end. It is vague here. ${filler}end.`;
    const from = text.indexOf('It is');
    const range = passageAround(text, from, from + 2);
    expect(text.slice(range.from, range.to)).toBe('It is vague here.');
  });
});
