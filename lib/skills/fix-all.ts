import { analyzeSkill, findingKey } from '../analysis';
import { applyChangesToText } from '../editing/changes';

const MAX_PASSES = 3;
// Only mechanical rules whose fix is right in context. Others (casing, punctuation, deletions) need a person to look.
const SAFE_RULES = new Set(['verbose-phrase', 'nominalization', 'generic-intro', 'filler']);
const isSafeRule = (rule: string) => rule.startsWith('fm-') || SAFE_RULES.has(rule);

/** Quoted, emphasised or tabled text is usually an example of what not to write, not an instruction. */
function isMention(text: string, from: number): boolean {
  const lineStart = text.lastIndexOf('\n', from - 1) + 1;
  return /["“'*_`(]$/.test(text.slice(lineStart, from)) || text.slice(lineStart).trimStart().startsWith('|');
}

/**
 * Applies the safe rule-based fixes the user has not dismissed. A fix can reveal another one
 * (quoting a value makes the frontmatter parse), so it re-analyzes up to MAX_PASSES times.
 */
export function autoFixSkill(content: string, slug: string, dismissed: ReadonlySet<string>): { content: string; applied: number } {
  let text = content;
  let applied = 0;
  for (let pass = 0; pass < MAX_PASSES; pass++) {
    const fixes = analyzeSkill(text, slug).findings.flatMap((finding) =>
      finding.fix && isSafeRule(finding.rule) && !isMention(text, finding.fix.from) && !dismissed.has(findingKey(finding)) ? [finding.fix] : [],
    );
    const result = applyChangesToText(text, fixes);
    if (result.count === 0) break;
    text = result.text;
    applied += result.count;
  }
  return { content: text, applied };
}
