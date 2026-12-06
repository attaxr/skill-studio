import { describe, expect, it } from 'vitest';
import { analyzeSkill } from '@/lib/analysis';
import { countSyllables, measureReadability } from '@/lib/analysis/computational-rules';
import { buildDocumentModel } from '@/lib/analysis/document';

const skill = (body: string, name = 'My Custom Skill') =>
  `---\nname: ${name}\ndescription: Summarises incident reports into a short timeline for the on-call engineer.\n---\n\n# Incidents\n\n${body}\n`;

const rules = (text: string) => analyzeSkill(text, 'some-folder').findings.map((finding) => finding.rule);

describe('name handling', () => {
  it('never proposes renaming a skill to match its folder or id', () => {
    const findings = analyzeSkill(skill('## When to use\n\nUse it for incidents.'), 'k57abc123convexid').findings;
    expect(findings.map((finding) => finding.rule)).not.toContain('fm-name-mismatch');
    const nameFixes = findings.filter((finding) => finding.fix && /name/i.test(finding.fix.label));
    expect(nameFixes).toEqual([]);
  });
});

describe('syllables and readability', () => {
  it.each([
    ['cat', 1],
    ['table', 2],
    ['make', 1],
    ['jumped', 1],
    ['agent', 2],
    ['readability', 5],
  ])('%s has %i syllables', (word, expected) => {
    expect(countSyllables(word)).toBe(expected);
  });

  it('scores dense prose as harder than plain prose', () => {
    const plain = measureReadability(buildDocumentModel('The cat sat. The dog ran. We ate.', '').sentences)!;
    const dense = measureReadability(
      buildDocumentModel('Comprehensive organisational documentation necessitates considerable deliberation.', '').sentences,
    )!;
    expect(dense.grade).toBeGreaterThan(plain.grade);
    expect(dense.ease).toBeLessThan(plain.ease);
  });
});

describe('computational rules', () => {
  it('rewrites described steps as commands', () => {
    const text = skill('## Workflow\n\n1. The agent should run the tests.\n2. Open the report.');
    const finding = analyzeSkill(text, 'x').findings.find((item) => item.rule === 'non-imperative');
    expect(finding?.fix?.insert).toBe('Run');
    expect(text.slice(finding!.fix!.from, finding!.fix!.to)).toBe('The agent should run');
  });

  it('turns light verb + nominalisation into a verb', () => {
    const text = skill('Perform an analysis of the logs before you reply.');
    const finding = analyzeSkill(text, 'x').findings.find((item) => item.rule === 'nominalization');
    expect(finding?.fix?.insert).toBe('Analyze');
  });

  it('flags determiner-driven agreement errors', () => {
    expect(rules(skill('Each report are stored in the folder.'))).toContain('agreement');
    expect(rules(skill('These files is stored in the folder.'))).toContain('agreement');
    expect(rules(skill('Each report is stored in the folder.'))).not.toContain('agreement');
    expect(rules(skill('These data are stored in the folder.'))).not.toContain('agreement');
  });

  it('flags mixed requirement keyword case', () => {
    expect(rules(skill('You MUST reply. You MUST cite. You must sign. You must date.'))).toContain('modal-consistency');
  });

  it('ignores code when matching', () => {
    expect(rules(skill('```\nEach report are fine here\n```'))).not.toContain('agreement');
  });
});
