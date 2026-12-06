import { describe, expect, it } from 'vitest';
import { analyzeSkill } from '@/lib/analysis';

const DESCRIPTION = 'Summarises incident reports into a timeline. Use when an incident closes.';
const skill = (frontmatter: string, body = '# Incidents\n\nWrite the timeline.\n') => `---\n${frontmatter}\n---\n\n${body}`;
const findingsFor = (text: string, folder = 'incident-notes') => analyzeSkill(text, folder).findings;
const rules = (text: string, folder?: string) => findingsFor(text, folder).map((finding) => finding.rule);

describe('Agent Skills specification checks', () => {
  it('passes a skill that follows the specification', () => {
    const text = skill(`name: incident-notes\ndescription: ${DESCRIPTION}\nlicense: MIT\nmetadata:\n  version: "1.0"`);
    expect(rules(text).filter((rule) => rule.startsWith('fm-') || rule === 'skill-length')).toEqual([]);
  });

  it('warns when the name breaks the naming rules or is too long', () => {
    for (const name of ['Incident-Notes', 'incident--notes', `a${'-b'.repeat(40)}`]) {
      const finding = findingsFor(skill(`name: ${name}\ndescription: ${DESCRIPTION}`)).find((item) => item.rule === 'fm-name-format');
      expect(finding?.severity).toBe('warning');
      expect(finding?.fix).toBeUndefined();
    }
  });

  it('warns without renaming when the name does not match the folder', () => {
    const finding = findingsFor(skill(`name: incident-summary\ndescription: ${DESCRIPTION}`)).find((item) => item.rule === 'fm-name-folder');
    expect(finding?.severity).toBe('warning');
    expect(finding?.fix).toBeUndefined();
  });

  it('warns about optional fields that break their constraints', () => {
    const text = skill(
      `name: incident-notes\ndescription: ${DESCRIPTION}\nlicense: ""\ncompatibility: ${'x'.repeat(501)}\nmetadata:\n  version: 1.0\nallowed-tools:\n  - Read`,
    );
    expect(rules(text)).toEqual(expect.arrayContaining(['fm-license', 'fm-compatibility', 'fm-metadata-values', 'fm-type']));
  });

  it('warns when the body is over 500 lines', () => {
    const body = `# Incidents\n\n${'- Step\n'.repeat(510)}`;
    const finding = findingsFor(skill(`name: incident-notes\ndescription: ${DESCRIPTION}`, body)).find((item) => item.rule === 'skill-length');
    expect(finding?.severity).toBe('warning');
  });
});
