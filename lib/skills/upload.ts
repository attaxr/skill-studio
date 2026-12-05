import JSZip from 'jszip';
import { isSkillFilePath, MAX_IMPORT_FILES, parseSkillFile, type ParseOutcome } from './import';

export interface ImportSource {
  rootName: string;
  outcomes: ParseOutcome[];
  warnings: string[];
}

interface SourceEntry {
  path: string;
  readBytes: () => Promise<Uint8Array>;
}

const UPLOAD_ROOT = 'uploaded-skills';
const MACOS_METADATA = '__MACOSX/';

function decodeUtf8(bytes: Uint8Array): string | null {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

async function parseEntries(entries: SourceEntry[], rootName: string): Promise<ImportSource> {
  const skillEntries = entries.filter((entry) => isSkillFilePath(entry.path));
  const warnings: string[] = [];
  if (skillEntries.length === 0) warnings.push('No SKILL.md files were found in this selection.');
  if (skillEntries.length > MAX_IMPORT_FILES) {
    warnings.push(`Only the first ${MAX_IMPORT_FILES} SKILL.md files were read. Import the rest separately.`);
  }

  const outcomes: ParseOutcome[] = [];
  for (const entry of skillEntries.slice(0, MAX_IMPORT_FILES)) {
    const text = decodeUtf8(await entry.readBytes());
    outcomes.push(
      text === null
        ? { ok: false, path: entry.path, reason: 'The file is not valid UTF-8 text.' }
        : parseSkillFile(entry.path, text, rootName),
    );
  }
  return { rootName, outcomes, warnings };
}

function relativeSegments(file: File): string[] {
  const relative = (file as File & { webkitRelativePath?: string }).webkitRelativePath ?? '';
  return relative.split('/').filter(Boolean);
}

export function readFolderSource(files: File[]): Promise<ImportSource> {
  const usable = files.filter((file) => !relativeSegments(file).includes(MACOS_METADATA.slice(0, -1)));
  const firstSegments = usable[0] ? relativeSegments(usable[0]) : [];
  const rootName = firstSegments.length > 1 ? firstSegments[0] : UPLOAD_ROOT;

  const entries = usable.map((file) => {
    const segments = relativeSegments(file);
    return {
      path: segments.length > 1 ? segments.slice(1).join('/') : file.name,
      readBytes: async () => new Uint8Array(await file.arrayBuffer()),
    };
  });
  return parseEntries(entries, rootName);
}

function commonTopFolder(paths: string[]): string {
  const segmented = paths.map((path) => path.split('/'));
  if (segmented.length === 0 || segmented.some((segments) => segments.length < 2)) return '';
  const first = segmented[0][0];
  return segmented.every((segments) => segments[0] === first) ? first : '';
}

export async function readZipSource(file: File): Promise<ImportSource> {
  let archive: JSZip;
  try {
    archive = await JSZip.loadAsync(file);
  } catch {
    throw new Error('That file is not a readable ZIP archive.');
  }

  const files = Object.values(archive.files).filter(
    (entry) => !entry.dir && !entry.name.startsWith(MACOS_METADATA),
  );
  const topFolder = commonTopFolder(files.map((entry) => entry.name));
  const rootName = topFolder || file.name.replace(/\.zip$/i, '') || UPLOAD_ROOT;

  const entries = files.map((entry) => ({
    path: topFolder ? entry.name.slice(topFolder.length + 1) : entry.name,
    readBytes: () => entry.async('uint8array'),
  }));
  return parseEntries(entries, rootName);
}
