import { checkFilePath, MAX_FILES_PER_SKILL, type SkillFile } from './files';
import { readFrontmatterValue, SKILL_FILE_NAME } from './model';

export interface SplitProposal {
  skill: string;
  files: SkillFile[];
}

/** Reads the model's "=== FILE: path ===" sections. Returns an error message when the answer can't be used safely. */
export function parseSplit(text: string, originalName: string | null): SplitProposal | { error: string } {
  const sections = text.split(/^=== FILE:\s*(.+?)\s*===[ \t]*$/m);
  let skill: string | null = null;
  const files: SkillFile[] = [];
  for (let index = 1; index < sections.length; index += 2) {
    const path = sections[index].trim();
    const content = sections[index + 1].replace(/^\r?\n/, '').trimEnd() + '\n';
    if (path === SKILL_FILE_NAME) {
      skill = content;
      continue;
    }
    const checked = checkFilePath(path);
    if (!checked.ok) return { error: `The AI proposed an unsafe file path (${path}). Try again.` };
    if (files.some((file) => file.path === checked.path)) continue;
    files.push({ path: checked.path, content });
  }
  if (!skill || !skill.startsWith('---')) return { error: 'The AI answer had no usable SKILL.md. Try again.' };
  if (files.length === 0) return { error: 'The AI did not move anything into reference files. Try again.' };
  if (files.length > MAX_FILES_PER_SKILL) return { error: 'The AI proposed too many files. Try again.' };
  if (originalName !== null && readFrontmatterValue(skill, 'name') !== originalName) {
    return { error: 'The AI changed the skill name, so the proposal was discarded. Try again.' };
  }
  return { skill, files };
}
