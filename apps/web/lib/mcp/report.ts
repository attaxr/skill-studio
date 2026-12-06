import type { Severity } from '../analysis';

export const REPORT_FORMATS = ['html', 'json', 'md'] as const;
export type ReportFormat = (typeof REPORT_FORMATS)[number];

export interface ReportFix {
  issue: string;
  source: 'rule' | 'ai';
  original: string;
  insert: string;
}

export interface ReportFinding {
  severity: Severity;
  title: string;
  rule: string;
  excerpt?: string;
}

export interface ReportSkill {
  slug: string;
  status: 'fixed' | 'unchanged' | 'preview' | 'failed';
  before: number;
  after: number;
  scores: { label: string; score: number }[];
  fixes: ReportFix[];
  remaining: ReportFinding[];
  note?: string;
}

export interface FixReport {
  title: string;
  generatedAt: string;
  applied: boolean;
  ai: boolean;
  skills: ReportSkill[];
}

const SEVERITY_ORDER: Severity[] = ['error', 'warning', 'suggestion'];
const SEVERITY_LABEL: Record<Severity, string> = { error: 'Errors', warning: 'Warnings', suggestion: 'Suggestions' };
const STATUS_LABEL: Record<ReportSkill['status'], string> = {
  fixed: 'Fixed',
  unchanged: 'No changes',
  preview: 'Preview',
  failed: 'Failed',
};
const MAX_DIFF = 400;

export function renderReport(report: FixReport, format: ReportFormat): string {
  if (format === 'json') return JSON.stringify(report, null, 2);
  return format === 'md' ? renderMarkdown(report) : renderHtml(report);
}

function totals(report: FixReport) {
  const fixes = report.skills.flatMap((skill) => skill.fixes);
  const average = (pick: (skill: ReportSkill) => number) =>
    report.skills.length === 0 ? 0 : Math.round(report.skills.reduce((sum, skill) => sum + pick(skill), 0) / report.skills.length);
  return {
    changed: report.skills.filter((skill) => skill.fixes.length > 0).length,
    rule: fixes.filter((fix) => fix.source === 'rule').length,
    ai: fixes.filter((fix) => fix.source === 'ai').length,
    before: average((skill) => skill.before),
    after: average((skill) => skill.after),
    open: report.skills.reduce((sum, skill) => sum + skill.remaining.length, 0),
  };
}

const signed = (value: number) => (value > 0 ? `+${value}` : `${value}`);
const clip = (text: string) => (text.length > MAX_DIFF ? `${text.slice(0, MAX_DIFF - 1)}…` : text);
const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
const when = (iso: string) => new Date(iso).toUTCString().replace(' GMT', ' UTC');

function bySeverity(findings: ReportFinding[]) {
  return SEVERITY_ORDER.map((severity) => ({ severity, items: findings.filter((finding) => finding.severity === severity) })).filter(
    (group) => group.items.length > 0,
  );
}

/* ---------- Markdown ---------- */

const cell = (text: string) => text.replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();
const inline = (text: string) => `\`${text.replace(/`/g, 'ˋ').replace(/\s+/g, ' ')}\``;

function renderMarkdown(report: FixReport): string {
  const sum = totals(report);
  const lines = [
    `# ${report.title}`,
    '',
    `${when(report.generatedAt)} · ${report.applied ? 'Changes saved' : 'Preview, nothing saved'} · ${report.ai ? 'Rules and AI' : 'Rules only'}`,
    '',
    `${plural(sum.changed, 'skill')} of ${report.skills.length} changed. ${plural(sum.rule, 'rule fix', 'rule fixes')}, ${plural(sum.ai, 'AI fix', 'AI fixes')}. Average score ${sum.before} → ${sum.after}. ${plural(sum.open, 'finding')} still open.`,
    '',
    '| Skill | Status | Before | After | Change | Fixes | Open |',
    '| --- | --- | ---: | ---: | ---: | ---: | ---: |',
    ...report.skills.map(
      (skill) =>
        `| ${cell(skill.slug)} | ${STATUS_LABEL[skill.status]} | ${skill.before} | ${skill.after} | ${signed(skill.after - skill.before)} | ${skill.fixes.length} | ${skill.remaining.length} |`,
    ),
  ];
  for (const skill of report.skills) {
    lines.push('', `## ${skill.slug}`, '', `${STATUS_LABEL[skill.status]}. Score ${skill.before} → ${skill.after}.`);
    if (skill.note) lines.push('', `> ${cell(skill.note)}`);
    if (skill.scores.length > 0) lines.push('', skill.scores.map((score) => `${score.label} ${score.score}`).join(' · '));
    if (skill.fixes.length > 0) {
      lines.push('', '### Changes', '');
      for (const fix of skill.fixes) {
        lines.push(`- **${cell(fix.issue)}** (${fix.source === 'ai' ? 'AI' : 'Rule'}): ${inline(clip(fix.original) || '(nothing)')} → ${inline(clip(fix.insert) || '(removed)')}`);
      }
    }
    for (const group of bySeverity(skill.remaining)) {
      lines.push('', `### ${SEVERITY_LABEL[group.severity]} still open`, '');
      for (const finding of group.items) {
        lines.push(`- ${cell(finding.title)} \`${finding.rule}\`${finding.excerpt ? `: ${inline(finding.excerpt)}` : ''}`);
      }
    }
  }
  return `${lines.join('\n')}\n`;
}

/* ---------- HTML ---------- */

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] ?? char);

const anchor = (slug: string) => `skill-${slug.replace(/[^a-z0-9-]/gi, '-')}`;

function meter(label: string, value: number, id: string): string {
  const clamped = Math.max(0, Math.min(100, value));
  return `<div data-slot="meter" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${clamped}" aria-labelledby="${id}" data-band="${band(clamped)}" style="--meter-value:${clamped}%"><span data-slot="meter-label" id="${id}">${escapeHtml(label)}</span><span data-slot="meter-value">${clamped}</span><div data-slot="meter-track"><div data-slot="meter-indicator" style="inset-inline-start:0;width:${clamped}%"></div></div></div>`;
}

const band = (score: number) => (score >= 80 ? 'good' : score >= 60 ? 'fair' : 'poor');

function delta(before: number, after: number): string {
  const change = after - before;
  const direction = change > 0 ? 'up' : change < 0 ? 'down' : 'flat';
  return `<span class="delta" data-direction="${direction}">${signed(change)}</span>`;
}

function renderSkill(skill: ReportSkill, index: number): string {
  const fixes = skill.fixes
    .map(
      (fix) => `<li class="fix">
  <p class="fix-head"><span class="fix-issue">${escapeHtml(fix.issue)}</span><span class="tag" data-source="${fix.source}">${fix.source === 'ai' ? 'AI' : 'Rule'}</span></p>
  <div class="diff"><del>${fix.original ? escapeHtml(clip(fix.original)) : '<span class="empty">nothing</span>'}</del><ins>${fix.insert ? escapeHtml(clip(fix.insert)) : '<span class="empty">removed</span>'}</ins></div>
</li>`,
    )
    .join('\n');
  const remaining = bySeverity(skill.remaining)
    .map(
      (group) => `<h4 class="severity" data-severity="${group.severity}">${SEVERITY_LABEL[group.severity]} <span class="count">${group.items.length}</span></h4>
<ul class="findings">${group.items
        .map(
          (finding) =>
            `<li><span class="finding-title">${escapeHtml(finding.title)}</span> <code class="rule">${escapeHtml(finding.rule)}</code>${finding.excerpt ? `<q>${escapeHtml(finding.excerpt)}</q>` : ''}</li>`,
        )
        .join('')}</ul>`,
    )
    .join('\n');

  return `<section class="skill" id="${anchor(skill.slug)}" aria-labelledby="${anchor(skill.slug)}-title">
<header class="skill-head">
  <h2 id="${anchor(skill.slug)}-title">${escapeHtml(skill.slug)}</h2>
  <p class="skill-meta"><span class="status" data-status="${skill.status}">${STATUS_LABEL[skill.status]}</span><span class="score-pair"><span class="num">${skill.before}</span><span class="arrow" aria-label="to">→</span><span class="num strong">${skill.after}</span>${delta(skill.before, skill.after)}</span></p>
</header>
${skill.note ? `<p class="note">${escapeHtml(skill.note)}</p>` : ''}
${skill.scores.length > 0 ? `<div class="meters">${skill.scores.map((score, scoreIndex) => meter(score.label, score.score, `m${index}-${scoreIndex}`)).join('')}</div>` : ''}
<h3>Changes <span class="count">${skill.fixes.length}</span></h3>
${skill.fixes.length > 0 ? `<ol class="fixes">${fixes}</ol>` : '<p class="quiet">No changes were made to this skill.</p>'}
<h3>Still open <span class="count">${skill.remaining.length}</span></h3>
${skill.remaining.length > 0 ? remaining : '<p class="quiet">Nothing left to fix.</p>'}
</section>`;
}

function renderHtml(report: FixReport): string {
  const sum = totals(report);
  const rows = report.skills
    .map(
      (skill) => `<tr>
  <th scope="row"><a href="#${anchor(skill.slug)}">${escapeHtml(skill.slug)}</a></th>
  <td><span class="status" data-status="${skill.status}">${STATUS_LABEL[skill.status]}</span></td>
  <td class="num">${skill.before}</td>
  <td class="num strong">${skill.after}</td>
  <td class="num">${delta(skill.before, skill.after)}</td>
  <td class="num">${skill.fixes.length}</td>
  <td class="num">${skill.remaining.length}</td>
</tr>`,
    )
    .join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${escapeHtml(report.title)}</title>
<style>${REPORT_CSS}</style>
</head>
<body>
<main class="page">
<header class="page-head">
  <h1>${escapeHtml(report.title)}</h1>
  <p class="page-meta"><time datetime="${escapeHtml(report.generatedAt)}">${when(report.generatedAt)}</time><span>${report.applied ? 'Changes saved' : 'Preview, nothing saved'}</span><span>${report.ai ? 'Rules and AI' : 'Rules only'}</span></p>
</header>
<dl class="summary">
  <div><dt>Skills changed</dt><dd><span class="num strong">${sum.changed}</span> of ${report.skills.length}</dd></div>
  <div><dt>Fixes applied</dt><dd><span class="num strong">${sum.rule + sum.ai}</span> <span class="quiet">${sum.rule} rule, ${sum.ai} AI</span></dd></div>
  <div><dt>Average score</dt><dd><span class="num">${sum.before}</span> → <span class="num strong">${sum.after}</span> ${delta(sum.before, sum.after)}</dd></div>
  <div><dt>Still open</dt><dd><span class="num strong">${sum.open}</span> ${sum.open === 1 ? 'finding' : 'findings'}</dd></div>
</dl>
<div class="table-wrap">
<table>
<caption>Skills in this run</caption>
<thead><tr><th scope="col">Skill</th><th scope="col">Status</th><th scope="col" class="num">Before</th><th scope="col" class="num">After</th><th scope="col" class="num">Change</th><th scope="col" class="num">Fixes</th><th scope="col" class="num">Open</th></tr></thead>
<tbody>
${rows}
</tbody>
</table>
</div>
${report.skills.map(renderSkill).join('\n')}
<footer class="page-foot">Generated by Skill Studio. Scores run from 0 to 100 and use the same rules as the editor.</footer>
</main>
</body>
</html>
`;
}

// Skill Studio's tokens (app/globals.css) plus the ui-sdk web.css meter rules, so the file renders on its own.
const REPORT_CSS = `
:root {
  color-scheme: light;
  --background: oklch(0.99 0 0);
  --foreground: oklch(0.21 0.01 260);
  --card: oklch(0.975 0.004 260);
  --muted: oklch(0.955 0.005 260);
  --muted-foreground: oklch(0.47 0.012 260);
  --primary: oklch(0.48 0.16 258);
  --destructive: oklch(0.53 0.19 27);
  --warning: oklch(0.52 0.12 70);
  --success: oklch(0.5 0.12 155);
  --border: oklch(0.91 0.006 260);
  --ring: oklch(0.55 0.15 258);
  --ui-foreground: var(--foreground);
  --ui-muted: var(--muted);
  --ui-primary: var(--primary);
  --ui-radius: 0.375rem;
  --ui-spacing: 0.25rem;
  --ui-font-size: 0.875rem;
  --font-sans: 'Geist', system-ui, -apple-system, 'Segoe UI', sans-serif;
  --font-mono: 'Geist Mono', ui-monospace, 'SF Mono', Menlo, Consolas, monospace;
}
*, *::before, *::after { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; }
body { margin: 0; background: var(--background); color: var(--foreground); font: 400 0.9375rem/1.6 var(--font-sans); -webkit-font-smoothing: antialiased; }
::selection { background: color-mix(in oklab, var(--primary) 22%, transparent); }
a { color: var(--primary); text-underline-offset: 0.2em; text-decoration-thickness: 1px; }
a:hover { text-decoration-thickness: 2px; }
a:focus-visible { outline: 2px solid var(--ring); outline-offset: 2px; border-radius: 2px; }
.num { font-variant-numeric: tabular-nums; }
.strong { font-weight: 600; }
.quiet { color: var(--muted-foreground); }
.page { max-width: 60rem; margin: 0 auto; padding: 3.5rem 1.5rem 4rem; }
.page-head h1 { margin: 0; font-size: 1.75rem; line-height: 1.2; font-weight: 600; letter-spacing: -0.02em; text-wrap: balance; }
.page-meta { display: flex; flex-wrap: wrap; gap: 0.25rem 1rem; margin: 0.5rem 0 0; color: var(--muted-foreground); font-size: 0.875rem; }
.page-meta > * + *::before { content: ''; display: inline-block; width: 3px; height: 3px; margin-inline-end: 1rem; border-radius: 50%; background: currentColor; vertical-align: middle; }
.summary { display: grid; grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr)); gap: 0; margin: 2rem 0 0; border-block: 1px solid var(--border); }
.summary > div { padding: 1rem 1.25rem 1rem 0; }
.summary > div + div { padding-inline-start: 1.25rem; border-inline-start: 1px solid var(--border); }
.summary dt { color: var(--muted-foreground); font-size: 0.8125rem; }
.summary dd { margin: 0.25rem 0 0; font-size: 0.9375rem; }
.summary dd .strong { font-size: 1.375rem; letter-spacing: -0.01em; }
.table-wrap { margin-top: 2.5rem; overflow-x: auto; }
table { width: 100%; border-collapse: collapse; font-size: 0.875rem; }
caption { text-align: start; font-weight: 600; font-size: 1rem; padding-bottom: 0.75rem; }
th, td { padding: 0.625rem 0.75rem; border-bottom: 1px solid var(--border); text-align: start; vertical-align: baseline; }
th:first-child, td:first-child { padding-inline-start: 0; }
thead th { color: var(--muted-foreground); font-weight: 500; font-size: 0.8125rem; }
tbody th { font-weight: 500; font-family: var(--font-mono); font-size: 0.8125rem; }
th.num, td.num { text-align: end; }
.status { display: inline-block; padding: 0.0625rem 0.5rem; border: 1px solid var(--border); border-radius: 999px; background: var(--card); font-size: 0.75rem; font-weight: 500; white-space: nowrap; }
.status[data-status='fixed'] { border-color: color-mix(in oklab, var(--success) 40%, var(--border)); color: var(--success); }
.status[data-status='failed'] { border-color: color-mix(in oklab, var(--destructive) 40%, var(--border)); color: var(--destructive); }
.status[data-status='preview'] { border-color: color-mix(in oklab, var(--primary) 40%, var(--border)); color: var(--primary); }
.delta { font-variant-numeric: tabular-nums; font-size: 0.8125rem; font-weight: 500; }
.delta[data-direction='up'] { color: var(--success); }
.delta[data-direction='down'] { color: var(--destructive); }
.delta[data-direction='flat'] { color: var(--muted-foreground); }
.skill { margin-top: 3.5rem; padding-top: 2rem; border-top: 1px solid var(--border); scroll-margin-top: 1.5rem; }
.skill-head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 0.5rem 1.5rem; }
.skill-head h2 { margin: 0; font-family: var(--font-mono); font-size: 1.125rem; font-weight: 600; letter-spacing: -0.01em; overflow-wrap: anywhere; }
.skill-meta { display: flex; align-items: baseline; gap: 1rem; margin: 0; }
.score-pair { display: inline-flex; align-items: baseline; gap: 0.375rem; font-variant-numeric: tabular-nums; }
.score-pair .strong { font-size: 1.25rem; }
.arrow { color: var(--muted-foreground); }
.note { margin: 1rem 0 0; padding: 0.75rem 1rem; border: 1px solid var(--border); border-radius: var(--ui-radius); background: var(--card); font-size: 0.875rem; max-width: 72ch; }
.meters { display: grid; grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr)); gap: 1rem 2rem; margin-top: 1.5rem; }
h3 { display: flex; align-items: baseline; gap: 0.5rem; margin: 2rem 0 0.75rem; font-size: 0.9375rem; font-weight: 600; }
h4 { display: flex; align-items: baseline; gap: 0.5rem; margin: 1.25rem 0 0.5rem; font-size: 0.8125rem; font-weight: 600; }
.count { color: var(--muted-foreground); font-weight: 400; font-variant-numeric: tabular-nums; }
.severity::before { content: ''; width: 0.5rem; height: 0.5rem; border-radius: 2px; align-self: center; background: var(--muted-foreground); }
.severity[data-severity='error']::before { background: var(--destructive); }
.severity[data-severity='warning']::before { background: var(--warning); }
.severity[data-severity='suggestion']::before { background: var(--primary); }
.fixes, .findings { margin: 0; padding: 0; list-style: none; }
.fix { padding: 0.875rem 0; border-bottom: 1px solid var(--border); }
.fix:first-child { padding-top: 0; }
.fix-head { display: flex; align-items: baseline; justify-content: space-between; gap: 1rem; margin: 0 0 0.5rem; font-size: 0.875rem; font-weight: 500; }
.tag { flex: none; padding: 0 0.375rem; border-radius: 0.25rem; background: var(--muted); color: var(--muted-foreground); font-size: 0.6875rem; font-weight: 600; letter-spacing: 0.02em; text-transform: uppercase; }
.tag[data-source='ai'] { background: color-mix(in oklab, var(--primary) 12%, var(--background)); color: var(--primary); }
.diff { display: grid; gap: 0.25rem; font-family: var(--font-mono); font-size: 0.8125rem; line-height: 1.55; }
.diff del, .diff ins { display: block; padding: 0.375rem 0.625rem; border-radius: 0.25rem; text-decoration: none; white-space: pre-wrap; overflow-wrap: anywhere; }
.diff del { background: color-mix(in oklab, var(--destructive) 8%, var(--background)); color: oklch(0.42 0.15 27); }
.diff ins { background: color-mix(in oklab, var(--success) 9%, var(--background)); color: oklch(0.38 0.1 155); }
.diff del::before { content: '− '; } .diff ins::before { content: '+ '; }
.diff .empty { font-family: var(--font-sans); font-style: italic; opacity: 0.8; }
.findings li { padding: 0.375rem 0; font-size: 0.875rem; max-width: 80ch; }
.rule { color: var(--muted-foreground); font-family: var(--font-mono); font-size: 0.75rem; }
.findings q { display: block; margin-top: 0.125rem; color: var(--muted-foreground); font-family: var(--font-mono); font-size: 0.8125rem; quotes: none; overflow-wrap: anywhere; }
.page-foot { margin-top: 4rem; padding-top: 1.25rem; border-top: 1px solid var(--border); color: var(--muted-foreground); font-size: 0.8125rem; }
[data-slot='meter'] { display: grid; grid-template-columns: 1fr auto; gap: calc(var(--ui-spacing) * 1.5); width: 100%; min-width: 0; }
[data-slot='meter-label'] { font-size: calc(var(--ui-font-size) - 0.0625rem); font-weight: 500; }
[data-slot='meter-value'] { font-size: calc(var(--ui-font-size) - 0.0625rem); font-variant-numeric: tabular-nums; color: var(--muted-foreground); }
[data-slot='meter-track'] { position: relative; grid-column: 1 / -1; height: 0.375rem; overflow: hidden; border-radius: calc(var(--ui-radius) / 2); background: var(--ui-muted); }
[data-slot='meter-indicator'] { position: absolute; inset-block: 0; background: var(--ui-primary); }
[data-slot='meter'][data-band='fair'] [data-slot='meter-indicator'] { background: var(--warning); }
[data-slot='meter'][data-band='poor'] [data-slot='meter-indicator'] { background: var(--destructive); }
@media (max-width: 40rem) {
  .page { padding-top: 2rem; }
  .summary > div + div { padding-inline-start: 0; border-inline-start: 0; border-top: 1px solid var(--border); }
}
@media print {
  .page { max-width: none; padding: 0; }
  .skill { break-before: page; border-top: 0; margin-top: 0; }
  a { color: inherit; text-decoration: none; }
  .diff del, .diff ins, [data-slot='meter-indicator'], .tag { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
}
`;
