import { describe, expect, it } from 'vitest';
import { applyChangesToText } from '../editing/changes';
import { analyzeSkill } from './index';
import type { AiFinding } from './types';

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
