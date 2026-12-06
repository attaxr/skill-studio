// Files a skill bundles beside SKILL.md, following the Agent Skills folder conventions.
export const SKILL_FILE_DIRS = ['references', 'scripts', 'assets'] as const;
export const MAX_FILE_CHARS = 200_000;
export const MAX_FILES_PER_SKILL = 50;

export interface SkillFile {
  path: string;
  content: string;
}

/** Returns the cleaned path, or an error message when it isn't a safe file path inside the skill folder. */
export function checkFilePath(raw: string): { ok: true; path: string } | { ok: false; message: string } {
  const path = raw.trim().replaceAll('\\', '/').replace(/^\.\//, '');
  const segments = path.split('/');
  if (segments.length < 2 || !SKILL_FILE_DIRS.includes(segments[0] as (typeof SKILL_FILE_DIRS)[number])) {
    return { ok: false, message: `Put files in ${SKILL_FILE_DIRS.map((dir) => `${dir}/`).join(', ')}, like references/api.md.` };
  }
  if (segments.some((segment) => segment === '' || segment === '.' || segment === '..' || !/^[\w.-]+$/.test(segment))) {
    return { ok: false, message: 'Use letters, numbers, dots, hyphens and underscores in file and folder names.' };
  }
  if (path.length > 200) return { ok: false, message: 'Keep the path under 200 characters.' };
  return { ok: true, path };
}
