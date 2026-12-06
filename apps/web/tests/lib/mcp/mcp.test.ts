import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { authorize } from '@/lib/mcp/auth';
import { checkGrammar, filterFindings, lintSkill, summarizeLint } from '@/lib/mcp/lint';
import { renderReport, type FixReport } from '@/lib/mcp/report';

const report: FixReport = {
  title: 'Skill fix report',
  generatedAt: '2026-12-07T10:00:00.000Z',
  applied: true,
  ai: false,
  skills: [
    {
      slug: 'pdf-tools',
      status: 'fixed',
      before: 61,
      after: 84,
      scores: [{ label: 'Writing clarity', score: 84 }],
      fixes: [{ issue: 'Filler word', source: 'rule', original: 'really <b>simple</b> | pipe', insert: 'simple' }],
      remaining: [{ severity: 'warning', title: 'Vague wording', rule: 'vague-wording', excerpt: '<script>alert(1)</script>' }],
    },
  ],
};

describe('renderReport', () => {
  it('escapes skill text in HTML so a report cannot run script', () => {
    const html = renderReport(report, 'html');
    expect(html).not.toContain('<script>alert');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('&lt;b&gt;simple&lt;/b&gt;');
    expect(html).not.toMatch(/<script/i);
    expect(html).toContain('data-slot="meter"');
    expect(html).toContain('aria-valuenow="84"');
  });

  it('renders Markdown with escaped table cells and JSON that round-trips', () => {
    const md = renderReport({ ...report, skills: [{ ...report.skills[0], slug: 'a|b' }] }, 'md');
    expect(md).toContain(String.raw`| a\|b | Fixed | 61 | 84 | +23 | 1 | 1 |`);
    expect(md).toContain('### Warnings still open');
    expect(JSON.parse(renderReport(report, 'json'))).toEqual(report);
  });
});

describe('lint helpers', () => {
  const skill = readFileSync('skills/skill-studio-mcp/SKILL.md', 'utf8');

  it('filters findings by severity and category', () => {
    const findings = lintSkill('---\nname: x\n---\nBasically you should really just do it.\n', 'x').findings;
    expect(filterFindings(findings, { minSeverity: 'error' }).every((finding) => finding.severity === 'error')).toBe(true);
    expect(filterFindings(findings, { categories: ['grammar'] }).every((finding) => finding.category === 'grammar')).toBe(true);
  });

  it('applies the safe grammar fixes to plain prose and skips SKILL.md-only rules', () => {
    const result = checkGrammar('The the agent reads the file.');
    expect(result.findings.some((finding) => finding.category === 'frontmatter' || finding.category === 'structure')).toBe(false);
    expect(result.correctedText.length).toBeGreaterThan(0);
  });

  it('keeps the bundled usage skill free of errors', () => {
    const summary = summarizeLint(lintSkill(skill, 'skill-studio-mcp'), { minSeverity: 'error' });
    expect(summary.findings).toEqual([]);
  });
});

describe('authorize', () => {
  const request = (header?: string) => new Request('http://localhost/api/mcp', { headers: header ? { authorization: header } : {} });

  it('lets every request through when no token is configured', () => {
    expect(authorize(request(), '')).toBeNull();
    expect(authorize(request('Bearer anything'), '')).toBeNull();
  });

  it('rejects a missing or wrong token and accepts the right one', () => {
    expect(authorize(request(), 'secret')?.status).toBe(401);
    expect(authorize(request('Bearer nope'), 'secret')?.status).toBe(401);
    expect(authorize(request('Bearer secret'), 'secret')).toBeNull();
  });
});
