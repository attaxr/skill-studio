import type { ImportItemResult } from '@/lib/skills/import';

export interface ImportSummary {
  created: number;
  skipped: ImportItemResult[];
  warnings: string[];
}

export function summariseResults(results: ImportItemResult[], warnings: string[] = []): ImportSummary {
  return {
    created: results.filter((result) => result.status === 'created').length,
    skipped: results.filter((result) => result.status !== 'created'),
    warnings,
  };
}

function headline(summary: ImportSummary): string {
  const duplicates = summary.skipped.filter((result) => result.status === 'duplicate').length;
  const invalid = summary.skipped.length - duplicates;
  const parts = [`${summary.created} imported`];
  if (duplicates > 0) parts.push(`${duplicates} duplicate${duplicates === 1 ? '' : 's'} skipped`);
  if (invalid > 0) parts.push(`${invalid} invalid`);
  return parts.join(', ');
}

export function ImportReport({ summary }: { summary: ImportSummary }) {
  return (
    <div role="status" className="flex flex-col gap-3 rounded-lg border border-border bg-background p-4">
      <p className="text-sm font-medium text-foreground">{headline(summary)}</p>
      {summary.warnings.map((warning) => (
        <p key={warning} className="text-sm text-muted-foreground">
          {warning}
        </p>
      ))}
      {summary.skipped.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer text-foreground underline-offset-4 hover:underline">
            {`Show ${summary.skipped.length} skipped file${summary.skipped.length === 1 ? '' : 's'}`}
          </summary>
          <ul className="mt-2 flex flex-col gap-2">
            {summary.skipped.map((result) => (
              <li key={`${result.path}-${result.status}`} className="flex flex-col">
                <span className="font-mono text-xs text-foreground">{result.path}</span>
                <span className="text-muted-foreground">{result.reason}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

interface ImportProgressProps {
  done: number;
  total: number;
  label: string;
}

export function ImportProgress({ done, total, label }: ImportProgressProps) {
  return (
    <div role="status" className="flex flex-col gap-2">
      <p className="text-sm text-muted-foreground">{label}</p>
      <progress value={done} max={Math.max(total, 1)} className="h-2 w-full accent-primary" aria-label={label} />
    </div>
  );
}
