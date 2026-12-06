import { describe, expect, it } from 'vitest';
import { findingKey, analyzeSkill } from '@/lib/analysis';
import { applyChangesToText } from '@/lib/editing/changes';
import { applyAndRecord, autoFixSkill, fixSkillContent, remainingProblems, undoFix } from '@/lib/skills/fix-all';

const skill = (description: string, body: string) =>
  `---\nname: incident-notes\ndescription: ${description}\n---\n\n# Incidents\n\n${body}\n`;

describe('applyChangesToText', () => {
  it('applies non-overlapping changes and skips stale or overlapping ones', () => {
    const result = applyChangesToText('one two three', [
      { from: 0, to: 3, original: 'one', insert: '1', label: '' },
      { from: 2, to: 7, original: 'e two', insert: 'x', label: '' },
      { from: 8, to: 13, original: 'THREE', insert: '3', label: '' },
    ]);
    expect(result).toMatchObject({ text: '1 two three', count: 1 });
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

  it('applies every built-in fix, the dash fixes and earlier AI rewrites', () => {
    const body = 'Run the scan — then read it — and write it down — then stop — now.\n\nThe report lists every host.';
    const aiFindings = [
      {
        category: 'clarity' as const,
        severity: 'warning' as const,
        kind: 'subjective' as const,
        confidence: 'high' as const,
        title: 'Vague',
        explanation: '',
        suggestion: '',
        quote: 'The report lists every host.',
        replacement: 'The report lists every host it scanned.',
      },
    ];
    const { content } = autoFixSkill(skill('Scans hosts. Use when: a scan finishes.', body), 'incident-notes', new Set(), aiFindings);
    expect(content).not.toContain('—');
    expect(content).toContain('every host it scanned.');
  });

  it('leaves the AI what the rules cannot fix, but never the name or a split', () => {
    const body = 'Archive the logs. gzip the archive.';
    const titles = remainingProblems(skill('Compresses archives. Use when: a backup finishes.', body), 'incident-notes', new Set()).map(
      (problem) => problem.title,
    );
    expect(titles.some((title) => /lowercase/i.test(title))).toBe(true);
    expect(remainingProblems(skill('x', 'y'), 'other-folder', new Set()).some((problem) => /name/i.test(problem.title))).toBe(false);
  });

  it('leaves dismissed findings alone', () => {
    const dismissed = new Set(
      analyzeSkill(text, 'incident-notes').findings.filter((finding) => finding.fix).map((finding) => findingKey(finding)),
    );
    expect(autoFixSkill(text, 'incident-notes', dismissed)).toEqual({ content: text, applied: 0, fixes: [] });
  });
});

describe('undoFix', () => {
  const change = (from: number, original: string, insert: string) => ({ from, to: from + original.length, original, insert, label: 'Fix' });

  it('reverses one fix after later fixes moved it, and leaves the others', () => {
    const { text, fixes } = applyAndRecord('Run the scan. Read the log. Write it down.', [change(0, 'Run', 'Start'), change(14, 'Read', 'Check')], () => 'rule');
    expect(text).toBe('Start the scan. Check the log. Write it down.');
    expect(undoFix(text, fixes[0])).toBe('Run the scan. Check the log. Write it down.');
    expect(undoFix(undoFix(text, fixes[1])!, fixes[0])).toBe('Run the scan. Read the log. Write it down.');
  });

  it('refuses when the fixed text was edited since', () => {
    const { text, fixes } = applyAndRecord('Run the scan.', [change(0, 'Run', 'Start')], () => 'ai');
    expect(fixes[0]).toMatchObject({ issue: 'Fix', source: 'ai', original: 'Run', insert: 'Start' });
    expect(undoFix(text.replace('Start the', 'Begin the'), fixes[0])).toBeNull();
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

  it('removes a word repeated three times in one fix', () => {
    const { content } = autoFixSkill(skill('Scans hosts. Use when: a scan finishes.', 'Scan the the the host.'), 'incident-notes', new Set());
    expect(content).toContain('Scan the host.');
  });

  it('does not join a filler word to the next line', () => {
    expect(rules('Check what they actually\n  receive.')).not.toContain('filler');
  });
});

describe('fixSkillContent', () => {
  const text = skill('Summarises incident reports. Use when: an incident closes.', 'Perform an analysis of the logs.\n\nDo the thing with stuff.');
  const input = { content: text, slug: 'incident-notes', dismissed: new Set<string>(), aiFindings: [] };

  it('applies rule fixes without asking the AI when none is given', async () => {
    const result = await fixSkillContent(input);
    expect(result.content).toContain('Analyze the logs');
    expect(result.fixes.every((fix) => fix.source === 'rule')).toBe(true);
  });

  it('applies the AI edits for what is left and keeps rule fixes when the AI fails', async () => {
    const quote = 'Do the thing with stuff.';
    const ai = await fixSkillContent(input, async (document) => {
      const from = document.indexOf(quote);
      return [{ from, to: from + quote.length, original: quote, insert: 'Write one line per event.', label: 'Vague' }];
    });
    expect(ai.content).toContain('Write one line per event.');
    expect(ai.fixes.some((fix) => fix.source === 'ai')).toBe(true);

    const failed = await fixSkillContent(input, async () => {
      throw new Error('Add an AI provider in Settings.');
    });
    expect(failed.aiError).toBeInstanceOf(Error);
    expect(failed.content).toContain('Analyze the logs');
  });
});
