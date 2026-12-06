import { analyzeSkill, findingKey, type AiFinding, type Finding } from '../analysis';
import { applyChangesToText, type TextChange } from '../editing/changes';
import { CIRCUIT_OPEN_PREFIX } from '../ai/resilience';

const MAX_PASSES = 3;
const MAX_AI_PROBLEMS = 20;

/** Findings answered by splitting the skill into reference files, not by an edit. */
export const SPLIT_RULES: ReadonlySet<string> = new Set(['skill-length', 'long-document']);
// Capitalising a sentence start can break a command like `gzip`, so the AI decides those in context.
const CONTEXT_RULES = new Set(['sentence-case']);

/** The name stays as the author wrote it, and a split is its own action. */
export const canAskAi = (finding: Finding) => !SPLIT_RULES.has(finding.rule) && !finding.rule.startsWith('fm-name');

/** Quoted, emphasised or tabled text is usually an example of what not to write, not an instruction. */
function isMention(text: string, from: number): boolean {
  const lineStart = text.lastIndexOf('\n', from - 1) + 1;
  return /["“'*_`(]$/.test(text.slice(lineStart, from)) || text.slice(lineStart).trimStart().startsWith('|');
}

function openFindings(text: string, slug: string, dismissed: ReadonlySet<string>, aiFindings: readonly AiFinding[]) {
  return analyzeSkill(text, slug, aiFindings).findings.filter((finding) => !dismissed.has(findingKey(finding)));
}

const ANCHOR_LENGTH = 40;

/** One applied fix, with the text around it so it can be found and undone after other fixes moved it. */
export interface AppliedFix {
  issue: string;
  source: 'rule' | 'ai';
  original: string;
  insert: string;
  before: string;
  after: string;
}

/** Applies the changes and describes each one that landed, anchored in the new text. */
export function applyAndRecord(
  text: string,
  changes: readonly TextChange[],
  sourceOf: (change: TextChange) => 'rule' | 'ai',
): { text: string; fixes: AppliedFix[] } {
  const result = applyChangesToText(text, changes);
  let shift = 0;
  const fixes = result.applied.map((change) => {
    const from = change.from + shift;
    const to = from + change.insert.length;
    shift += change.insert.length - (change.to - change.from);
    return {
      issue: change.label,
      source: sourceOf(change),
      original: change.original,
      insert: change.insert,
      before: result.text.slice(Math.max(0, from - ANCHOR_LENGTH), from),
      after: result.text.slice(to, to + ANCHOR_LENGTH),
    };
  });
  return { text: result.text, fixes };
}

/** The text with one fix reversed, or null when the fixed text was edited since and cannot be found once. */
export function undoFix(text: string, fix: AppliedFix): string | null {
  // Undoing a neighbouring fix can change the far end of the anchors, so retry with less context.
  for (const length of [ANCHOR_LENGTH, 16, 6]) {
    const before = fix.before.slice(Math.max(0, fix.before.length - length));
    const needle = before + fix.insert + fix.after.slice(0, length);
    const at = text.indexOf(needle);
    if (at < 0) continue;
    if (text.indexOf(needle, at + 1) >= 0) return null;
    const from = at + before.length;
    return text.slice(0, from) + fix.original + text.slice(from + fix.insert.length);
  }
  return null;
}

/**
 * Applies every fix the rules and earlier AI reviews offer that the user has not dismissed. A fix can
 * reveal another one (quoting a value makes the frontmatter parse), so it re-analyzes up to MAX_PASSES times.
 */
export function autoFixSkill(
  content: string,
  slug: string,
  dismissed: ReadonlySet<string>,
  aiFindings: readonly AiFinding[] = [],
): { content: string; applied: number; fixes: AppliedFix[] } {
  let text = content;
  const fixes: AppliedFix[] = [];
  for (let pass = 0; pass < MAX_PASSES; pass++) {
    const sources = new Map<TextChange, 'rule' | 'ai'>();
    const changes = openFindings(text, slug, dismissed, aiFindings)
      .filter((finding) => !CONTEXT_RULES.has(finding.rule))
      .flatMap((finding) =>
        (finding.fixes ?? (finding.fix ? [finding.fix] : []))
          .filter((fix) => !isMention(text, fix.from))
          .map((fix) => {
            const change = { ...fix, label: finding.title };
            sources.set(change, finding.source === 'ai' ? 'ai' : 'rule');
            return change;
          }),
      );
    const result = applyAndRecord(text, changes, (change) => sources.get(change) ?? 'rule');
    if (result.fixes.length === 0) break;
    text = result.text;
    fixes.push(...result.fixes);
  }
  return { content: text, applied: fixes.length, fixes };
}

export interface FixProblem {
  title: string;
  suggestion: string;
  excerpt?: string;
}

/** What is left for the AI after the automatic fixes: findings with no fix, or one that needs context. */
export function remainingProblems(
  content: string,
  slug: string,
  dismissed: ReadonlySet<string>,
  aiFindings: readonly AiFinding[] = [],
): FixProblem[] {
  return openFindings(content, slug, dismissed, aiFindings)
    .filter((finding) => canAskAi(finding) && ((!finding.fix && !finding.fixes) || CONTEXT_RULES.has(finding.rule)))
    .slice(0, MAX_AI_PROBLEMS)
    .map(({ title, suggestion, excerpt }) => (excerpt ? { title, suggestion, excerpt } : { title, suggestion }));
}

/** An AI error after which no further request in the same run can succeed, so the rest get rule fixes only. */
export const stopsAi = (message: string) =>
  message.startsWith(CIRCUIT_OPEN_PREFIX) || message.startsWith('Add an AI provider') || message.startsWith('Set a model ID');

export type AskAiForFixes = (document: string, problems: FixProblem[]) => Promise<readonly TextChange[]>;

/**
 * One skill's Fix all: the rule fixes, then the AI for what is left, then the rules again over the AI's edits.
 * An AI failure keeps the rule fixes and is returned, not thrown.
 */
export async function fixSkillContent(
  skill: { content: string; slug: string; dismissed: ReadonlySet<string>; aiFindings: readonly AiFinding[] },
  askAi?: AskAiForFixes,
): Promise<{ content: string; fixes: AppliedFix[]; aiError?: unknown }> {
  const { slug, dismissed, aiFindings } = skill;
  const rules = autoFixSkill(skill.content, slug, dismissed, aiFindings);
  let content = rules.content;
  const fixes: AppliedFix[] = [...rules.fixes];
  const problems = askAi ? remainingProblems(content, slug, dismissed, aiFindings) : [];
  if (askAi && problems.length > 0) {
    try {
      const ai = applyAndRecord(content, await askAi(content, problems), () => 'ai');
      if (ai.fixes.length > 0) {
        fixes.push(...ai.fixes);
        const again = autoFixSkill(ai.text, slug, dismissed);
        content = again.content;
        fixes.push(...again.fixes);
      }
    } catch (aiError) {
      return { content, fixes, aiError };
    }
  }
  return { content, fixes };
}
