import { analyzeSkill, findingKey, type AiFinding, type AnalysisReport, type Finding, type Severity } from '../analysis';
import type { AnalysisCategory } from '../analysis/types';
import { applyChangesToText } from '../editing/changes';
import type { ReportFinding } from './report';

export const CATEGORIES = [
  'clarity',
  'instructions',
  'redundancy',
  'structure',
  'grammar',
  'frontmatter',
  'overlap',
  'style',
] as const satisfies readonly AnalysisCategory[];

// Plain prose has no frontmatter or sections, so those rules would only report that they are missing.
const PROSE_CATEGORIES: ReadonlySet<AnalysisCategory> = new Set(['grammar', 'clarity', 'style', 'redundancy', 'instructions']);
const SEVERITY_RANK: Record<Severity, number> = { error: 0, warning: 1, suggestion: 2 };

export interface LintFilter {
  categories?: readonly AnalysisCategory[];
  minSeverity?: Severity;
  kind?: 'objective' | 'subjective';
  maxFindings?: number;
}

export interface SlimFinding {
  key: string;
  rule: string;
  category: AnalysisCategory;
  severity: Severity;
  kind: 'objective' | 'subjective';
  source: 'rule' | 'ai';
  title: string;
  suggestion: string;
  excerpt?: string;
  fix?: { from: number; to: number; insert: string };
  fixable: boolean;
}

function slim(finding: Finding): SlimFinding {
  const fix = finding.fix ?? finding.fixes?.[0];
  return {
    key: findingKey(finding),
    rule: finding.rule,
    category: finding.category,
    severity: finding.severity,
    kind: finding.kind ?? 'subjective',
    source: finding.source ?? 'rule',
    title: finding.title,
    suggestion: finding.suggestion,
    ...(finding.excerpt ? { excerpt: finding.excerpt } : {}),
    ...(fix ? { fix: { from: fix.from, to: fix.to, insert: fix.insert } } : {}),
    fixable: Boolean(finding.fix || finding.fixes?.length),
  };
}

export function filterFindings(findings: readonly Finding[], filter: LintFilter): Finding[] {
  return findings.filter(
    (finding) =>
      (!filter.categories?.length || filter.categories.includes(finding.category)) &&
      (!filter.minSeverity || SEVERITY_RANK[finding.severity] <= SEVERITY_RANK[filter.minSeverity]) &&
      (!filter.kind || finding.kind === filter.kind),
  );
}

/** A skill's open findings, without the ones the user dismissed in the editor. */
export function lintSkill(
  content: string,
  slug: string,
  dismissed: ReadonlySet<string> = new Set(),
  aiFindings: readonly AiFinding[] = [],
): AnalysisReport {
  const report = analyzeSkill(content, slug, aiFindings);
  return { ...report, findings: report.findings.filter((finding) => !dismissed.has(findingKey(finding))) };
}

export function summarizeLint(report: AnalysisReport, filter: LintFilter) {
  const findings = filterFindings(report.findings, filter);
  const limit = filter.maxFindings ?? 50;
  return {
    overall: report.overall,
    scores: report.scores.map(({ id, label, score }) => ({ id, label, score })),
    stats: report.stats,
    frontmatter: report.frontmatter,
    totalFindings: findings.length,
    findings: findings.slice(0, limit).map(slim),
  };
}

export function remainingFindings(report: AnalysisReport, limit = 30): ReportFinding[] {
  return report.findings.slice(0, limit).map(({ severity, title, rule, excerpt }) => ({
    severity,
    title,
    rule,
    ...(excerpt ? { excerpt } : {}),
  }));
}

/** Runs the grammar and writing rules over prose that is not a full SKILL.md, and offers the text with every fix applied. */
export function checkGrammar(text: string, maxFindings = 50) {
  const findings = analyzeSkill(text, 'text').findings.filter((finding) => PROSE_CATEGORIES.has(finding.category));
  const changes = findings.flatMap((finding) =>
    (finding.fixes ?? (finding.fix ? [finding.fix] : [])).map((fix) => ({ ...fix, label: finding.title })),
  );
  const corrected = applyChangesToText(text, changes);
  return {
    totalFindings: findings.length,
    findings: findings.slice(0, maxFindings).map(slim),
    fixesApplied: corrected.count,
    correctedText: corrected.text,
  };
}
