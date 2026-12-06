import type { AiFinding } from './types';
import { trimOverlap } from '../editing/changes';
import { analyzeComputational, measureReadability } from './computational-rules';
import { analyzeFrontmatter } from './frontmatter-rules';
import { analyzeGrammar } from './grammar-rules';
import { analyzeLinguistics } from './linguistic-rules';
import { buildDocumentModel } from './document';
import { analyzeOverlap } from './overlap-rules';
import { scoreDimensions } from './scoring';
import { analyzeSlop } from './slop-rules';
import { analyzeStructure } from './structure-rules';
import { analyzeWriting } from './writing-rules';
import type { AnalysisCategory, AnalysisReport, Finding, FindingKind, TextFix } from './types';

export type { AiFinding, AnalysisReport, Finding, FindingKind, Severity, TextFix } from './types';

const EXCERPT_LENGTH = 120;

const WHITESPACE_RUN = /\s+/g;

function clip(text: string): string {
  const flat = text.replace(WHITESPACE_RUN, ' ').trim();
  return flat.length > EXCERPT_LENGTH ? `${flat.slice(0, EXCERPT_LENGTH - 1)}…` : flat;
}

function defaultKind(category: AnalysisCategory): FindingKind {
  return category === 'grammar' || category === 'frontmatter' || category === 'structure' ? 'objective' : 'subjective';
}

function hasRange(finding: Finding): finding is Finding & { from: number; to: number } {
  return finding.from !== undefined && finding.to !== undefined && finding.to > finding.from;
}

export function findingKey(finding: Pick<Finding, 'rule' | 'from' | 'excerpt' | 'title'>): string {
  return [finding.rule, finding.from ?? '', finding.excerpt ?? finding.title].join('|');
}

function locateQuote(text: string, quote: string): { from: number; to: number } | null {
  const needle = quote.trim();
  if (needle.length === 0) return null;
  const from = text.indexOf(needle);
  return from < 0 ? null : { from, to: from + needle.length };
}

/** The suggested rewrite is in the text and the quoted original is gone, so the finding is resolved. */
function isApplied(text: string, finding: AiFinding): boolean {
  const replacement = finding.replacement.trim();
  if (replacement === '' || !text.includes(replacement)) return false;
  // A rewrite that keeps the quote and adds to it still contains the quote once applied.
  return locateQuote(text, finding.quote) === null || replacement.includes(finding.quote.trim());
}

function aiToFinding(text: string, finding: AiFinding): Finding {
  const range = locateQuote(text, finding.quote);
  const original = range ? text.slice(range.from, range.to) : '';
  const insert = range ? trimOverlap(text, range.from, range.to, finding.replacement) : '';
  const hasRewrite = range !== null && finding.replacement.trim() !== '' && insert !== original;
  const fix: TextFix | undefined = range && hasRewrite
    ? { from: range.from, to: range.to, original, insert, label: 'Apply suggested rewrite' }
    : undefined;

  return {
    id: '',
    category: finding.category,
    rule: `ai-${finding.category}`,
    severity: finding.severity,
    title: finding.title,
    explanation: finding.explanation,
    suggestion: finding.suggestion,
    from: range?.from,
    to: range?.to,
    fix,
    kind: finding.kind,
    confidence: finding.confidence,
    source: 'ai',
  };
}

export function analyzeSkill(text: string, folderName: string, aiFindings: readonly AiFinding[] = []): AnalysisReport {
  const model = buildDocumentModel(text, folderName);
  const overlap = analyzeOverlap(model);

  const collected: Finding[] = [
    ...analyzeFrontmatter(model),
    ...analyzeGrammar(model),
    ...analyzeLinguistics(model),
    ...analyzeComputational(model),
    ...analyzeSlop(model),
    ...analyzeWriting(model),
    ...analyzeStructure(model),
    ...overlap.findings,
    ...aiFindings.filter((finding) => !isApplied(text, finding)).map((finding) => aiToFinding(text, finding)),
  ];

  // One copy per finding: these objects are new, so setting the id after the sort is safe.
  const findings: Finding[] = collected.map((finding) => ({
    ...finding,
    excerpt: hasRange(finding) ? clip(text.slice(finding.from, finding.to)) : undefined,
    kind: finding.kind ?? defaultKind(finding.category),
    source: finding.source ?? 'rule',
  }));
  findings.sort((a, b) => (a.from ?? -1) - (b.from ?? -1));
  for (let index = 0; index < findings.length; index += 1) findings[index].id = `${index}-${findings[index].rule}`;

  const scores = scoreDimensions(findings);
  const overall = Math.round(scores.reduce((sum, dimension) => sum + dimension.score, 0) / scores.length);
  const frontmatterErrors = findings.filter((finding) => finding.category === 'frontmatter' && finding.severity === 'error');
  const frontmatterWarnings = findings.filter(
    (finding) => finding.category === 'frontmatter' && finding.severity === 'warning',
  );

  return {
    findings,
    scores,
    overall,
    stats: {
      words: model.words,
      sentences: model.sentences.length,
      estimatedTokens: Math.ceil(text.length / 4),
      readingMinutes: Math.round((model.words / 220) * 10) / 10,
      readability: measureReadability(model.sentences),
    },
    outline: model.outline,
    sections: overlap.sections,
    frontmatter: {
      present: model.frontmatter !== null,
      valid: model.frontmatter?.closed === true && frontmatterErrors.length === 0,
      errorCount: frontmatterErrors.length,
      warningCount: frontmatterWarnings.length,
    },
  };
}
