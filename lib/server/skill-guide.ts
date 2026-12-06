import { readFile } from 'node:fs/promises';
import path from 'node:path';

const SKILL_GUIDE_DIR = path.join(process.cwd(), '.claude/skills/agent-skills-authoring');

export function readSkillGuideFile(file: 'SKILL.md' | 'scripts/check_skill.py') {
  return readFile(path.join(SKILL_GUIDE_DIR, file), 'utf8');
}
