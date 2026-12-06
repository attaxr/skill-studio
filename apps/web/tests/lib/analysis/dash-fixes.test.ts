import { describe, expect, it } from 'vitest';
import { applyChangesToText } from '@/lib/editing/changes';
import { analyzeSkill } from '@/lib/analysis';

const skill = [
  '---',
  'name: dashes',
  'description: Use when testing dash fixes.',
  '---',
  'Run the scan — then read the report.',
  'Pick one tool—the fastest.',
  'Keep it short —.',
  '— a dash that opens a line',
  '`a — b` stays as code.',
  'Write the summary — it matters — and stop.',
  '',
].join('\n');

describe('em dash fixes', () => {
  it('replaces every prose dash and leaves code alone', () => {
    const finding = analyzeSkill(skill, 'dashes').findings.find((f) => f.rule === 'slop-dashes');
    expect(finding?.fixes).toHaveLength(6);
    const { text } = applyChangesToText(skill, finding!.fixes!);
    expect(text).toContain('Run the scan, then read the report.');
    expect(text).toContain('Pick one tool, the fastest.');
    expect(text).toContain('Keep it short.');
    expect(text).toContain('\na dash that opens a line');
    expect(text).toContain('`a — b` stays as code.');
    expect(text).toContain('Write the summary, it matters, and stop.');
    expect(analyzeSkill(text, 'dashes').findings.some((f) => f.rule === 'slop-dashes')).toBe(false);
  });
});
