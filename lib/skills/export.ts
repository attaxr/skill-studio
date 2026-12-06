import JSZip from 'jszip';
import type { SkillFile } from './files';
import { SKILL_FILE_NAME, toSkillId } from './model';

export interface ExportableSkill {
  slug: string;
  name: string;
  content: string;
  categoryName: string | null;
  /** Bundled files beside SKILL.md, like references/api.md. */
  files?: readonly SkillFile[];
}

export interface ExportOptions {
  groupByCategory: boolean;
  includePrompt: boolean;
  /** Where agents can fetch the latest versions, like http://localhost:3000. */
  studioUrl?: string;
}

export interface ExportFile {
  path: string;
  content: string;
}

export const PROMPT_FILE_NAME = 'UPDATE_SKILLS.md';
const UNCATEGORISED_FOLDER = 'uncategorized';

export function skillFolder(skill: ExportableSkill, groupByCategory: boolean): string {
  if (!groupByCategory) return skill.slug;
  const category = skill.categoryName ? toSkillId(skill.categoryName) : '';
  return `${category || UNCATEGORISED_FOLDER}/${skill.slug}`;
}

export function buildUpdatePrompt(
  skills: readonly ExportableSkill[],
  options: Pick<ExportOptions, 'groupByCategory' | 'studioUrl'>,
): string {
  const api = options.studioUrl ? `${options.studioUrl}/api/skills` : null;
  const manifest = skills
    .map((skill) => {
      const file = `\`${skillFolder(skill, options.groupByCategory)}/${SKILL_FILE_NAME}\``;
      const bundled = skill.files?.length ? skill.files.map((extra) => `\`${extra.path}\``).join(', ') : 'none';
      return api
        ? `| \`${skill.name}\` | ${file} | ${bundled} | ${api}/${encodeURIComponent(skill.slug)} |`
        : `| \`${skill.name}\` | ${file} | ${bundled} |`;
    })
    .join('\n');

  const fetchSection = api
    ? `
## Getting the new versions

Read them from the export folder if you have it. Otherwise fetch them from Skill Studio, which always serves the latest saved version:

- \`GET ${api}\` returns JSON listing every skill with its \`name\`, \`slug\`, \`category\`, \`updatedAt\` and \`url\`.
- \`GET ${api}/<slug>\` returns that skill's \`${SKILL_FILE_NAME}\` as Markdown.
- \`GET ${api}/<slug>/files/<path>\` returns one bundled file, like \`${api}/<slug>/files/references/api.md\`. The JSON list includes each skill's \`files\`.

For example: \`curl -s ${api}\`. If Skill Studio is not reachable from where you run, use the export folder and tell me.

## Authoring rules

Before you change any \`${SKILL_FILE_NAME}\`, read the authoring skill at \`${options.studioUrl}/api/skill-guide\` and follow it. It covers the Agent Skills specification limits and how to suggest edits. Its validator is at \`${options.studioUrl}/api/skill-guide/check-skill\`; save it as \`check_skill.py\` and run \`python check_skill.py <skill-folder>\` on every skill you write.
`
    : '';

  return `# Update our existing agent skills to the versions changed in Skill Studio

The skills below were edited and reviewed in Skill Studio. They are newer than the copies installed in my project. Update the installed skills so they match these versions.

## Inputs

- **New versions**: the export folder that contains this file, where each skill is a \`${SKILL_FILE_NAME}\` inside its own folder${api ? ', or the Skill Studio URLs below' : ''}.
- **Installed skills**: ask me for the folder if you cannot find it. Common locations are \`.claude/skills/\`, \`.agents/skills/\` and \`skills/\`.
${fetchSection}
## Skills changed in Skill Studio

| Frontmatter name | Exported file | Bundled files |${api ? ' Skill Studio URL |' : ''}
| --- | --- | --- |${api ? ' --- |' : ''}
${manifest}

## Steps

1. List every \`${SKILL_FILE_NAME}\` in the installed skills folder and read the \`name\` field from each file's YAML frontmatter.
2. Match each new version to an installed skill by the frontmatter \`name\`, exactly as written. If no name matches, match by the folder name. Do not guess beyond that.
3. For each match, show me a short summary of what changes, then replace the installed \`${SKILL_FILE_NAME}\` with the new version and write its bundled files (create \`references/\`, \`scripts/\` or \`assets/\` if needed).
4. For a new version with no installed match, create a folder named after its exported folder and save the skill and its bundled files there.
5. Validate each skill you wrote${api ? ' with the validator above' : ''}. Fix errors; report warnings, but never fix a warning by renaming.
6. Report what you updated, what you created, what you left alone, and any validation warnings.

## Rules

- Keep every skill's \`name\` and folder name exactly as they are. Never rename a skill or its folder.
- Write \`${SKILL_FILE_NAME}\` and the bundled files listed for each skill. Leave every other file in the skill folder untouched, and never delete files.
- If a skill is too long, fix it by moving detail into a new \`references/<topic>.md\` file and adding a line to \`${SKILL_FILE_NAME}\` that says when to read it. Creating files is part of the fix.
- Do not delete installed skills that are missing from this list.
- Before you overwrite a file, check that the new version starts with valid YAML frontmatter containing \`name\` and \`description\`. Skip and report any that do not.
- Follow the Agent Skills limits: \`description\` at most 1024 characters, \`compatibility\` at most 500, \`metadata\` values as strings, and a body under 500 lines and about 5,000 tokens.
- If an installed skill has local edits that the new version would remove, stop and ask me before overwriting it.
`;
}

export function buildExportFiles(skills: readonly ExportableSkill[], options: ExportOptions): ExportFile[] {
  const files: ExportFile[] = skills.flatMap((skill) => {
    const folder = skillFolder(skill, options.groupByCategory);
    return [
      { path: `${folder}/${SKILL_FILE_NAME}`, content: skill.content },
      ...(skill.files ?? []).map((extra) => ({ path: `${folder}/${extra.path}`, content: extra.content })),
    ];
  });
  if (options.includePrompt) files.push({ path: PROMPT_FILE_NAME, content: buildUpdatePrompt(skills, options) });
  return files;
}

type DirectoryHandle = {
  getDirectoryHandle(name: string, options: { create: boolean }): Promise<DirectoryHandle>;
  getFileHandle(name: string, options: { create: boolean }): Promise<{
    createWritable(): Promise<{ write(data: string): Promise<void>; close(): Promise<void> }>;
  }>;
};

type DirectoryPickerWindow = Window & {
  showDirectoryPicker?: (options: { mode: 'readwrite'; id?: string }) => Promise<DirectoryHandle>;
};

export function canWriteToFolder(): boolean {
  return typeof window !== 'undefined' && typeof (window as DirectoryPickerWindow).showDirectoryPicker === 'function';
}

/** Writes into a folder the user picks (Chromium browsers). Returns false if the user cancelled. */
export async function writeToFolder(files: readonly ExportFile[]): Promise<boolean> {
  const picker = (window as DirectoryPickerWindow).showDirectoryPicker;
  if (!picker) throw new Error('This browser cannot write to folders. Download a ZIP instead.');
  let root: DirectoryHandle;
  try {
    root = await picker({ mode: 'readwrite', id: 'skill-export' });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return false;
    throw error;
  }
  for (const file of files) {
    const segments = file.path.split('/');
    const fileName = segments.pop()!;
    let directory = root;
    for (const segment of segments) directory = await directory.getDirectoryHandle(segment, { create: true });
    const writable = await (await directory.getFileHandle(fileName, { create: true })).createWritable();
    await writable.write(file.content);
    await writable.close();
  }
  return true;
}

export function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadZip(files: readonly ExportFile[], rootName: string) {
  const zip = new JSZip();
  const folder = zip.folder(rootName)!;
  for (const file of files) folder.file(file.path, file.content);
  downloadBlob(await zip.generateAsync({ type: 'blob' }), `${rootName}.zip`);
}
