'use client';

import { useRef, useState, type ChangeEvent } from 'react';
import { useImportSkills } from '@/lib/hooks/use-library';
import { errorMessage } from '@/lib/hooks/use-skills';
import { batchItems, type ImportItemResult } from '@/lib/skills/import';
import { readFolderSource, readZipSource, type ImportSource } from '@/lib/skills/upload';
import { buttonSecondary } from '@/components/skill-studio/ui-classes';
import { ImportProgress, ImportReport, summariseResults, type ImportSummary } from './import-report';

const FOLDER_PICKER = { webkitdirectory: '', directory: '' } as Record<string, string>;

export function ImportPanel() {
  const importSkills = useImportSkills();
  const folderInput = useRef<HTMLInputElement>(null);
  const zipInput = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const isBusy = progress !== null;

  async function runImport(read: () => Promise<ImportSource>) {
    setSummary(null);
    setError(null);
    setProgress({ done: 0, total: 0 });
    try {
      const source = await read();
      const results: ImportItemResult[] = [];
      const items = [];
      for (const outcome of source.outcomes) {
        if (outcome.ok) {
          items.push({ ...outcome.skill, importedFrom: `upload:${source.rootName}/${outcome.skill.path}` });
        } else {
          results.push({ path: outcome.path, status: 'invalid', reason: outcome.reason });
        }
      }

      const batches = batchItems(items);
      setProgress({ done: 0, total: items.length });
      let done = 0;
      for (const batch of batches) {
        results.push(...(await importSkills(batch)));
        done += batch.length;
        setProgress({ done, total: items.length });
      }
      setSummary(summariseResults(results, source.warnings));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : errorMessage(caught));
    } finally {
      setProgress(null);
    }
  }

  function handleFolderChange(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (files.length > 0) void runImport(async () => readFolderSource(files));
  }

  function handleZipChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) void runImport(() => readZipSource(file));
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h2 className="text-base font-semibold text-foreground">Import from your computer</h2>
        <p className="max-w-prose text-sm leading-relaxed text-muted-foreground">
          Choose a folder or ZIP archive. Every SKILL.md inside it is found, including nested folders. Each file needs
          YAML frontmatter with a description, and an optional name. Duplicate skill ids are skipped, and each skill is
          placed in a category named after its parent folder.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => folderInput.current?.click()}
          disabled={isBusy}
          className={`${buttonSecondary} justify-start`}
        >
          Upload a folder
        </button>
        <button
          type="button"
          onClick={() => zipInput.current?.click()}
          disabled={isBusy}
          className={`${buttonSecondary} justify-start`}
        >
          Upload a ZIP file
        </button>
      </div>

      <input
        ref={folderInput}
        type="file"
        multiple
        onChange={handleFolderChange}
        className="sr-only"
        tabIndex={-1}
        aria-label="Folder to import"
        {...FOLDER_PICKER}
      />
      <input
        ref={zipInput}
        type="file"
        accept=".zip,application/zip"
        onChange={handleZipChange}
        className="sr-only"
        tabIndex={-1}
        aria-label="ZIP file to import"
      />

      {progress && (
        <ImportProgress
          done={progress.done}
          total={progress.total}
          label={progress.total === 0 ? 'Reading files…' : `Importing ${progress.done} of ${progress.total} skills…`}
        />
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {summary && <ImportReport summary={summary} />}
    </div>
  );
}
