import { describe, expect, it } from 'vitest';
import { checkRewrite, removeDashes } from '@/lib/ai/rewrite-check';

const doc = '---\nname: notes\ndescription: Use when writing notes.\n---\n\n# Notes\n\nIt is kind of important to save often.\n';
const from = doc.indexOf('It is');
const to = doc.indexOf('\n', from);

describe('checkRewrite', () => {
  it('accepts a clean rewrite', () => {
    expect(checkRewrite(doc, from, to, 'Save the file after every change.', 'vague-reference')).toEqual([]);
  });

  it('flags em dashes and issues the rewrite introduces', () => {
    const problems = checkRewrite(doc, from, to, 'Save often — in order to keep your work.', 'vague-reference');
    expect(problems.some((problem) => problem.includes('dash'))).toBe(true);
    expect(problems.some((problem) => problem.includes('in order to'))).toBe(true);
  });

  it('reports when the original issue is still there', () => {
    const problems = checkRewrite(doc, from, to, 'It is important to save often.', 'vague-reference');
    expect(problems.some((problem) => problem.startsWith('The original issue is still there'))).toBe(true);
  });
});

describe('removeDashes', () => {
  it('turns dashes into commas', () => {
    expect(removeDashes('Save often — always.')).toBe('Save often, always.');
  });
});
