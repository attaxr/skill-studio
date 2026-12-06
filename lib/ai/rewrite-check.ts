import { analyzeSkill } from '../analysis';
import type { Finding } from '../analysis/types';

const DASH = /\s?[—–]\s?/;
const MAX_PROBLEMS = 6;

const inRange = (finding: Finding, from: number, to: number) =>
  finding.from !== undefined && finding.from >= from && finding.from < Math.max(to, from + 1);
const keyOf = (finding: Finding) => `${finding.rule}|${finding.excerpt ?? ''}`;

/**
 * Runs the app's own grammar and style rules over an AI rewrite of document[from, to) and lists
 * what it got wrong: dashes, new findings the original passage didn't have, or the target issue
 * still present. Empty when the rewrite is clean.
 */
export function checkRewrite(document: string, from: number, to: number, insert: string, targetRule: string): string[] {
  const problems: string[] = [];
  if (DASH.test(insert) && !DASH.test(document.slice(from, to))) {
    problems.push('It uses an em or en dash. Use a comma, colon, parentheses or a new sentence instead.');
  }

  const before = new Set(analyzeSkill(document, 'skill').findings.filter((f) => inRange(f, from, to)).map(keyOf));
  const rewritten = `${document.slice(0, from)}${insert}${document.slice(to)}`;
  for (const finding of analyzeSkill(rewritten, 'skill').findings) {
    if (problems.length >= MAX_PROBLEMS) break;
    if (!inRange(finding, from, from + insert.length)) continue;
    const quoted = finding.excerpt ? ` (“${finding.excerpt}”)` : '';
    if (finding.rule === targetRule) problems.push(`The original issue is still there${quoted}: ${finding.suggestion}`);
    else if (!before.has(keyOf(finding))) problems.push(`${finding.title}${quoted}: ${finding.suggestion}`);
  }
  return problems;
}

/** Last resort when the model keeps using dashes: swap each for a comma. */
export function removeDashes(text: string): string {
  return text.replace(/\s*[—–]\s*/g, ', ').replace(/,\s*([.,;:!?])/g, '$1');
}
