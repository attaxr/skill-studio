import { describe, expect, it } from 'vitest';
import { findingKey, analyzeSkill } from '../analysis';
import { applyChangesToText } from '../editing/changes';
import { autoFixSkill } from './fix-all';

const skill = (description: string, body: string) =>
  `---\nname: incident-notes\ndescription: ${description}\n---\n\n# Incidents\n\n${body}\n`;

describe('applyChangesToText', () => {
  it('applies non-overlapping changes and skips stale or overlapping ones', () => {
    const result = applyChangesToText('one two three', [
      { from: 0, to: 3, original: 'one', insert: '1', label: '' },
      { from: 2, to: 7, original: 'e two', insert: 'x', label: '' },
      { from: 8, to: 13, original: 'THREE', insert: '3', label: '' },
    ]);
    expect(result).toEqual({ text: '1 two three', count: 1 });
  });
});

describe('autoFixSkill', () => {
  const text = skill(
    'Summarises incident reports into a timeline. Use when: an incident closes.',
    'Perform an analysis of the logs before writing the summary.',
  );

  it('applies fixes, including ones a previous fix revealed', () => {
    const { content, applied } = autoFixSkill(text, 'incident-notes', new Set());
    expect(applied).toBeGreaterThan(0);
    expect(content).toContain('Analyze the logs');
    expect(content).toContain('name: incident-notes');
    expect(autoFixSkill(content, 'incident-notes', new Set()).applied).toBe(0);
  });

  it('leaves quoted examples of what not to write alone', () => {
    const body = 'Prefer verbs: write "analyze the log", not "perform an analysis of the log".\n\n| Avoid | Use |\n| utilize | use |';
    const { content } = autoFixSkill(skill('Teaches plain style. Use when: editing prose.', body), 'incident-notes', new Set());
    expect(content).toContain(body);
  });

  it('leaves fixes that need a person to check, like casing', () => {
    const body = 'Archive the logs. gzip the archive.';
    const { content } = autoFixSkill(skill('Compresses archives. Use when: a backup finishes.', body), 'incident-notes', new Set());
    expect(content).toContain(body);
  });

  it('removes filler without capitalising a wrapped line', () => {
    const body = 'Check what an unauthenticated request\n  actually receives.';
    const { content } = autoFixSkill(skill('Checks access. Use when: auditing.', body), 'incident-notes', new Set());
    expect(content).toContain('unauthenticated request\n  receives.');
  });

  it('leaves dismissed findings alone', () => {
    const dismissed = new Set(
      analyzeSkill(text, 'incident-notes').findings.filter((finding) => finding.fix).map((finding) => findingKey(finding)),
    );
    expect(autoFixSkill(text, 'incident-notes', dismissed)).toEqual({ content: text, applied: 0 });
  });
});

describe('rule fixes that used to be wrong', () => {
  const rules = (body: string) =>
    analyzeSkill(skill('Summarises incident reports into a timeline. Use when: an incident closes.', body), 'incident-notes').findings.map(
      (finding) => finding.rule,
    );

  it('does not flag agreement after a preposition or in a question', () => {
    expect(rules('Findings on one endpoint are grouped. Ask what would a reviewer do next.')).not.toContain('agreement');
    expect(rules('Each finding are grouped.')).toContain('agreement');
  });

  it('does not treat a heading and the next paragraph as a repeated word', () => {
    expect(rules('## When to scan\n\nScan the host.')).not.toContain('repeated-word');
    expect(rules('Scan the the host.')).toContain('repeated-word');
  });

  it('does not join a filler word to the next line', () => {
    expect(rules('Check what they actually\n  receive.')).not.toContain('filler');
  });
});
