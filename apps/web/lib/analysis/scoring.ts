import type { AnalysisCategory, DimensionScore, Finding, ScoreDeduction, Severity } from './types';

interface DeductionRule {
  label: string;
  ruleIds: string[];
  perFinding: number;
  max: number;
}

interface Dimension {
  id: AnalysisCategory;
  label: string;
  rules: DeductionRule[];
}

const SEVERITY_DEDUCTIONS: Record<Severity, { label: string; perFinding: number; max: number }> = {
  error: { label: 'Frontmatter errors', perFinding: 15, max: 60 },
  warning: { label: 'Frontmatter warnings', perFinding: 5, max: 25 },
  suggestion: { label: 'Frontmatter suggestions', perFinding: 2, max: 6 },
};

const DIMENSIONS: readonly Dimension[] = [
  {
    id: 'clarity',
    label: 'Writing clarity',
    rules: [
      { label: 'Filler words', ruleIds: ['filler'], perFinding: 1.5, max: 12 },
      { label: 'Verbose phrasing', ruleIds: ['verbose-phrase', 'verbose-sentence'], perFinding: 2, max: 16 },
      { label: 'Vague wording', ruleIds: ['vague-wording'], perFinding: 1, max: 12 },
      { label: 'Generic introductions', ruleIds: ['generic-intro'], perFinding: 4, max: 12 },
      { label: 'Closing summaries', ruleIds: ['closing-summary'], perFinding: 3, max: 9 },
      { label: 'Artificial-sounding language', ruleIds: ['artificial-language'], perFinding: 1.5, max: 12 },
      { label: 'Hard-to-read prose', ruleIds: ['readability'], perFinding: 6, max: 6 },
      { label: 'Nominalisations', ruleIds: ['nominalization'], perFinding: 1.5, max: 9 },
      { label: 'Unclear references', ruleIds: ['vague-reference'], perFinding: 1, max: 5 },
      { label: 'AI review: clarity', ruleIds: ['ai-clarity'], perFinding: 3, max: 15 },
    ],
  },
  {
    id: 'instructions',
    label: 'Instruction quality',
    rules: [
      { label: 'Hedged instructions', ruleIds: ['hedged-instruction'], perFinding: 2, max: 12 },
      { label: 'Conflicting requirements', ruleIds: ['conflict'], perFinding: 8, max: 24 },
      { label: 'No trigger conditions', ruleIds: ['missing-trigger'], perFinding: 15, max: 15 },
      { label: 'No workflow section', ruleIds: ['missing-workflow'], perFinding: 8, max: 8 },
      { label: 'No concrete examples', ruleIds: ['no-examples'], perFinding: 6, max: 6 },
      { label: 'Steps not written as commands', ruleIds: ['non-imperative'], perFinding: 1.5, max: 9 },
      { label: 'AI review: instructions', ruleIds: ['ai-instructions'], perFinding: 4, max: 20 },
    ],
  },
  {
    id: 'redundancy',
    label: 'Redundancy',
    rules: [
      { label: 'Repeated sentences', ruleIds: ['repeated-sentence'], perFinding: 4, max: 20 },
      { label: 'AI review: redundancy', ruleIds: ['ai-redundancy'], perFinding: 3, max: 12 },
    ],
  },
  {
    id: 'structure',
    label: 'Structure',
    rules: [
      { label: 'Missing top-level heading', ruleIds: ['missing-h1'], perFinding: 6, max: 6 },
      { label: 'Skipped heading levels', ruleIds: ['heading-skip'], perFinding: 3, max: 9 },
      { label: 'Empty sections', ruleIds: ['empty-section'], perFinding: 3, max: 9 },
      { label: 'Duplicate headings', ruleIds: ['duplicate-heading'], perFinding: 3, max: 6 },
      { label: 'Document length', ruleIds: ['long-document'], perFinding: 5, max: 10 },
      { label: 'AI review: structure', ruleIds: ['ai-structure'], perFinding: 3, max: 9 },
    ],
  },
  {
    id: 'style',
    label: 'Natural writing',
    rules: [
      {
        label: 'AI-style phrasing',
        ruleIds: ['slop-phrase', 'slop-chatty-opener', 'slop-contrast', 'slop-copula'],
        perFinding: 2,
        max: 16,
      },
      { label: 'Repetitive sentence openers', ruleIds: ['slop-repeated-opener'], perFinding: 3, max: 9 },
      { label: 'Em dash density', ruleIds: ['slop-dashes'], perFinding: 2, max: 4 },
      { label: 'Passive voice', ruleIds: ['passive-voice'], perFinding: 6, max: 6 },
      { label: 'Repeated vocabulary', ruleIds: ['repeated-vocabulary'], perFinding: 2, max: 4 },
      { label: 'Mixed requirement keywords', ruleIds: ['modal-consistency'], perFinding: 3, max: 3 },
      { label: 'AI review: style', ruleIds: ['ai-style'], perFinding: 3, max: 15 },
    ],
  },
  {
    id: 'grammar',
    label: 'Grammar and mechanics',
    rules: [
      { label: 'Spelling', ruleIds: ['spelling'], perFinding: 2, max: 12 },
      { label: 'Grammar', ruleIds: ['repeated-word', 'article', 'could-of', 'contraction'], perFinding: 2, max: 12 },
      { label: 'Subject–verb agreement', ruleIds: ['agreement'], perFinding: 3, max: 12 },
      {
        label: 'Spacing and punctuation',
        ruleIds: ['double-space', 'space-punctuation', 'missing-space', 'sentence-case'],
        perFinding: 1,
        max: 8,
      },
      { label: 'Terminology', ruleIds: ['terminology'], perFinding: 1, max: 6 },
    ],
  },
  { id: 'frontmatter', label: 'Frontmatter validity', rules: [] },
  {
    id: 'overlap',
    label: 'Knowledge overlap',
    rules: [{ label: 'General knowledge passages', ruleIds: ['general-knowledge'], perFinding: 4, max: 40 }],
  },
];

function roundPoints(value: number): number {
  return Math.round(value * 10) / 10;
}

function frontmatterDeductions(findings: Finding[]): ScoreDeduction[] {
  const deductions: ScoreDeduction[] = [];
  for (const severity of ['error', 'warning', 'suggestion'] as const) {
    const count = findings.filter((finding) => finding.category === 'frontmatter' && finding.severity === severity).length;
    if (count === 0) continue;
    const rule = SEVERITY_DEDUCTIONS[severity];
    deductions.push({ label: rule.label, count, points: Math.min(rule.max, roundPoints(count * rule.perFinding)) });
  }
  return deductions;
}

export function scoreDimensions(findings: Finding[]): DimensionScore[] {
  // Count findings by category and rule in one pass, instead of filtering every finding for every rule.
  const counts = new Map<string, Map<string, number>>();
  for (const finding of findings) {
    let byRule = counts.get(finding.category);
    if (!byRule) counts.set(finding.category, (byRule = new Map()));
    byRule.set(finding.rule, (byRule.get(finding.rule) ?? 0) + 1);
  }

  return DIMENSIONS.map((dimension) => {
    const byRule = counts.get(dimension.id);
    const deductions: ScoreDeduction[] =
      dimension.id === 'frontmatter'
        ? frontmatterDeductions(findings)
        : dimension.rules.flatMap((rule) => {
            let count = 0;
            if (byRule) for (const ruleId of rule.ruleIds) count += byRule.get(ruleId) ?? 0;
            if (count === 0) return [];
            return [{ label: rule.label, count, points: Math.min(rule.max, roundPoints(count * rule.perFinding)) }];
          });

    const total = deductions.reduce((sum, deduction) => sum + deduction.points, 0);
    return {
      id: dimension.id,
      label: dimension.label,
      score: Math.max(0, Math.round(100 - total)),
      deductions,
    };
  });
}
