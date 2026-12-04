import { buildDocumentModel } from './document';
import { analyzeFrontmatter } from './frontmatter-rules';
import { analyzeGrammar } from './grammar-rules';
import { analyzeOverlap } from './overlap-rules';
import { scoreDimensions } from './scoring';
import { analyzeStructure } from './structure-rules';
import { analyzeWriting } from './writing-rules';
import type { AnalysisReport, Finding } from './types';

export type { AnalysisReport, Finding } from './types';

const EXCERPT_LENGTH = 120;

function clip(value: string): string {
  return value.replace(/\s+/g, ' ').trim().slice(0, EXCERPT_LENGTH);
}

export function analyzeSkill(text: string, folderName: string): AnalysisReport {
  const model = buildDocumentModel(text, folderName);
  const overlap = analyzeOverlap(model);

  const collected = [
    ...analyzeFrontmatter(model),
    ...analyzeGrammar(model),
    ...analyzeWriting(model),
    ...analyzeStructure(model),
    ...overlap.findings,
  ];

  const findings: Finding[] = collected
    .map((finding) => {
      const hasRange = finding.from !== undefined && finding.to !== undefined && finding.to > finding.from;
      return {
        ...finding,
        excerpt: hasRange ? clip(text.slice(finding.from, finding.to)) : undefined,
      };
    })
    .sort((a, b) => (a.from ?? -1) - (b.from ?? -1))
    .map((finding, index) => ({ ...finding, id: `${index}-${finding.rule}` }));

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
