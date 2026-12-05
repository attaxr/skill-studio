import { parse } from 'yaml';
import { SKILL_FILE_NAME, SKILL_ID_PATTERN, toSkillId, toTitle } from './model';

export const MAX_SKILL_CHARS = 200_000;
export const MAX_IMPORT_FILES = 300;
export const IMPORT_BATCH_SIZE = 50;
const BATCH_CHARACTER_BUDGET = 400_000;
const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---/;
const UNCATEGORIZED = 'Uncategorized';

export interface ParsedSkill {
  path: string;
  slug: string;
  name: string;
  description: string;
  content: string;
  categoryName: string;
}

export type ParseOutcome = { ok: true; skill: ParsedSkill } | { ok: false; path: string; reason: string };

export type ImportItemStatus = 'created' | 'duplicate' | 'invalid';

export interface ImportItemResult {
  path: string;
  status: ImportItemStatus;
  reason?: string;
}

export function isSkillFilePath(path: string): boolean {
  return path === SKILL_FILE_NAME || path.endsWith(`/${SKILL_FILE_NAME}`);
}

export function categoryForPath(path: string, rootName: string): string {
  const segments = path.split('/');
  const source = segments.length >= 3 ? segments[segments.length - 3] : rootName;
  return toTitle(toSkillId(source)) || UNCATEGORIZED;
}

function folderName(path: string, rootName: string): string {
  const segments = path.split('/');
  return segments.length >= 2 ? segments[segments.length - 2] : rootName;
}

function textField(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

export function parseSkillFile(path: string, text: string, rootName: string): ParseOutcome {
  const invalid = (reason: string): ParseOutcome => ({ ok: false, path, reason });

  if (text.trim() === '') return invalid('The file is empty.');
  if (text.length > MAX_SKILL_CHARS) {
    return invalid(`The file is larger than ${MAX_SKILL_CHARS.toLocaleString('en-US')} characters.`);
  }

  const block = FRONTMATTER.exec(text);
  if (!block) return invalid('Missing YAML frontmatter. Start the file with --- and add name and description.');

  let fields: unknown;
  try {
    fields = parse(block[1]);
  } catch {
    return invalid('The frontmatter is not valid YAML.');
  }
  if (!fields || typeof fields !== 'object' || Array.isArray(fields)) {
    return invalid('The frontmatter must contain key: value pairs.');
  }

  const record = fields as Record<string, unknown>;
  const description = textField(record.description);
  if (!description) return invalid('The frontmatter needs a non-empty description.');

  const declaredName = textField(record.name);
  const slug = toSkillId(declaredName ?? folderName(path, rootName));
  if (!SKILL_ID_PATTERN.test(slug)) {
    return invalid(`Cannot derive a valid skill id from "${declaredName ?? folderName(path, rootName)}".`);
  }

  return {
    ok: true,
    skill: {
      path,
      slug,
      name: declaredName ?? toTitle(slug),
      description,
      content: text,
      categoryName: categoryForPath(path, rootName),
    },
  };
}

export function chunked<T>(items: T[], size: number): T[][] {
  const groups: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    groups.push(items.slice(index, index + size));
  }
  return groups;
}

export function batchItems<T extends { content: string }>(items: T[]): T[][] {
  const batches: T[][] = [];
  let current: T[] = [];
  let size = 0;
  for (const item of items) {
    const isFull =
      current.length >= IMPORT_BATCH_SIZE || size + item.content.length > BATCH_CHARACTER_BUDGET;
    if (current.length > 0 && isFull) {
      batches.push(current);
      current = [];
      size = 0;
    }
    current.push(item);
    size += item.content.length;
  }
  if (current.length > 0) batches.push(current);
  return batches;
}
