'use client';

import { useRef, useState, type ChangeEvent } from 'react';
import { useImportSkills } from '@/lib/hooks/use-library';
import { errorMessage } from '@/lib/hooks/use-skills';
import { batchItems, type ImportItemResult } from '@/lib/skills/import';
import { readFolderSource, readZipSource, type ImportSource } from '@/lib/skills/upload';
import { FileArchive, FolderOpen } from 'lucide-react';
import { Button } from '@ui-sdk/react/button';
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
        results.push(...(await importSkills({ items: batch })));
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
      <ul className="flex flex-col gap-1 text-sm leading-relaxed text-muted-foreground">
        <li>Every SKILL.md inside is found, including in nested folders.</li>
        <li>Each file needs YAML frontmatter with a description.</li>
        <li>A skill goes into a category named after its parent folder.</li>
      </ul>

      <div className="grid gap-2 sm:grid-cols-2">
        <Button onClick={() => folderInput.current?.click()} disabled={isBusy} className="h-auto justify-start py-3">
          <FolderOpen aria-hidden="true" className="size-4" />
          Choose a folder
        </Button>
        <Button onClick={() => zipInput.current?.click()} disabled={isBusy} className="h-auto justify-start py-3">
          <FileArchive aria-hidden="true" className="size-4" />
          Choose a ZIP file
        </Button>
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
