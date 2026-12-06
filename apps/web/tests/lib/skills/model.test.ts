import { describe, expect, it } from 'vitest';
import { analyzeSkill } from '@/lib/analysis';
import { buildSkillFromBrief, readFrontmatterValue } from '@/lib/skills/model';

describe('buildSkillFromBrief', () => {
  it('writes the name, a description with its trigger, and numbered steps', () => {
    const content = buildSkillFromBrief({
      name: 'Incident summaries',
      purpose: 'Summarises incident reports into a timeline',
      triggers: '- An incident closes\nSomeone asks for a postmortem draft.',
      steps: '1. Read the incident channel\n2) List events by time\n\nWrite the summary',
    });
    expect(readFrontmatterValue(content, 'name')).toBe('incident-summaries');
    expect(readFrontmatterValue(content, 'description')).toBe(
      'Summarises incident reports into a timeline. Use when an incident closes; someone asks for a postmortem draft.',
    );
    expect(content).toContain('# Incident summaries');
    expect(content).toContain('- An incident closes.\n- Someone asks for a postmortem draft.');
    expect(content).toContain('1. Read the incident channel.\n2. List events by time.\n3. Write the summary.');
    expect(analyzeSkill(content, 'incident-summaries').findings.some((finding) => finding.rule.startsWith('fm-'))).toBe(false);
  });

  it('quotes a description that YAML would misread', () => {
    const content = buildSkillFromBrief({ name: 'Logs', purpose: 'Reads logs: errors first', triggers: '', steps: '' });
    expect(content).toContain('description: "Reads logs: errors first."');
    expect(readFrontmatterValue(content, 'description')).toBe('Reads logs: errors first.');
    expect(content).toContain('Describe the steps the agent should follow, in order.');
  });
});
