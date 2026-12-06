import { describe, expect, it } from 'vitest';
import { applyChangesToText } from '@/lib/editing/changes';
import { analyzeSkill } from '@/lib/analysis';
import type { AiFinding } from '@/lib/analysis/types';

const text = '---\nname: notes\ndescription: Use when writing notes.\n---\n\n# Notes\n\nIt is kind of important to save often.\n';
const finding: AiFinding = {
  category: 'clarity',
  severity: 'warning',
  kind: 'subjective',
  confidence: 'high',
  title: 'Vague instruction',
  explanation: '',
  suggestion: '',
  quote: 'It is kind of important to save often.',
  replacement: 'Save after every change.',
};
const aiCount = (content: string) => analyzeSkill(content, 'notes', [finding]).findings.filter((f) => f.source === 'ai').length;

describe('AI findings', () => {
  it('resolve once their suggested rewrite is applied', () => {
    const fix = analyzeSkill(text, 'notes', [finding]).findings.find((f) => f.source === 'ai')!.fix!;
    expect(aiCount(text)).toBe(1);
    expect(aiCount(applyChangesToText(text, [fix]).text)).toBe(0);
  });
});

describe('suggested rewrites never duplicate text', () => {
  const at = (quote: string, replacement: string): AiFinding => ({ ...finding, quote, replacement });
  const apply = (content: string, aiFinding: AiFinding) => {
    const fix = analyzeSkill(content, 'notes', [aiFinding]).findings.find((f) => f.source === 'ai')?.fix;
    return fix ? applyChangesToText(content, [fix]).text : content;
  };

  it('drops words the rewrite repeats from just outside the quote', () => {
    const rewritten = apply(text, at('kind of important to save', 'It is important to save'));
    expect(rewritten).toContain('\nIt is important to save often.\n');
    expect(apply(text, at('It is kind of important', 'important to save often'))).not.toContain('save often to save often');
  });

  it('counts a rewrite that keeps the quote and adds to it as applied, so it is not offered twice', () => {
    const extend = at('It is kind of important to save often.', 'It is kind of important to save often. Save before you close the file.');
    const once = apply(text, extend);
    expect(once.match(/Save before you close/g)).toHaveLength(1);
    expect(analyzeSkill(once, 'notes', [extend]).findings.some((f) => f.source === 'ai')).toBe(false);
  });
});
