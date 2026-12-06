import JSZip from 'jszip';
import { SKILL_FILE_NAME, toSkillId } from './model';

export interface ExportableSkill {
  slug: string;
  name: string;
  content: string;
  categoryName: string | null;
}

export interface ExportOptions {
  groupByCategory: boolean;
  includePrompt: boolean;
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

export function buildUpdatePrompt(skills: readonly ExportableSkill[], options: Pick<ExportOptions, 'groupByCategory'>): string {
  const manifest = skills
    .map((skill) => `| \`${skill.name}\` | \`${skillFolder(skill, options.groupByCategory)}/${SKILL_FILE_NAME}\` |`)
    .join('\n');

  return `# Update existing agent skills from this export

You are updating the agent skills installed in my project to match the reviewed versions in this export folder.

## Inputs

- **Export folder**: the folder that contains this file. Each skill is a \`${SKILL_FILE_NAME}\` file inside its own folder.
- **Target skills folder**: ask me for it if you cannot find it. Common locations are \`.claude/skills/\`, \`.agents/skills/\` and \`skills/\`.

## Skills in this export

| Frontmatter name | Exported file |
| --- | --- |
${manifest}

## Steps

1. List every \`${SKILL_FILE_NAME}\` in the target skills folder and read the \`name\` field from each file's YAML frontmatter.
2. Match each exported skill to an installed skill by the frontmatter \`name\`, exactly as written. If no name matches, match by the folder name. Do not guess beyond that.
3. For each match, show me a short diff summary of what changes, then replace the installed \`${SKILL_FILE_NAME}\` with the exported one.
4. For an exported skill with no match, create a new folder named after its exported folder and copy the file there.
5. Report what you updated, what you created, and what you left alone.

## Rules

- Keep every skill's \`name\` and folder name exactly as they are. Never rename a skill or its folder.
- Replace only \`${SKILL_FILE_NAME}\`. Leave scripts, references, assets and any other files in each skill folder untouched.
- Do not delete installed skills that are missing from this export.
- Before you overwrite a file, check that the exported file starts with valid YAML frontmatter containing \`name\` and \`description\`. Skip and report any that do not.
- If an installed skill has local edits that the export would remove, stop and ask me before overwriting it.
`;
}

export function buildExportFiles(skills: readonly ExportableSkill[], options: ExportOptions): ExportFile[] {
  const files = skills.map((skill) => ({
    path: `${skillFolder(skill, options.groupByCategory)}/${SKILL_FILE_NAME}`,
    content: skill.content,
  }));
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
