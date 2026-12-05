import type { AnalysisReport } from '@/lib/analysis';

interface ScoreOverviewProps {
  report: AnalysisReport;
}

function frontmatterSummary({ present, valid, errorCount }: AnalysisReport['frontmatter']): string {
  if (!present) return 'No frontmatter found.';
  if (valid) return 'Frontmatter is valid.';
  return `Frontmatter needs attention (${errorCount} ${errorCount === 1 ? 'error' : 'errors'}).`;
}

export function ScoreOverview({ report }: ScoreOverviewProps) {
  const { overall, stats, frontmatter, scores } = report;

  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="quality-heading" className="flex flex-col gap-3">
        <h2 id="quality-heading" className="text-sm font-semibold">
          Overall quality
        </h2>
        <p className="text-4xl font-semibold tabular-nums">
          {overall}
          <span className="text-base font-normal text-muted-foreground"> / 100</span>
        </p>
        <p className="text-sm text-muted-foreground">{frontmatterSummary(frontmatter)}</p>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
          <dt className="text-muted-foreground">Words</dt>
          <dd className="text-right tabular-nums">{stats.words}</dd>
          <dt className="text-muted-foreground">Sentences</dt>
          <dd className="text-right tabular-nums">{stats.sentences}</dd>
          <dt className="text-muted-foreground">Estimated tokens</dt>
          <dd className="text-right tabular-nums">{stats.estimatedTokens}</dd>
          <dt className="text-muted-foreground">Reading time</dt>
          <dd className="text-right tabular-nums">{stats.readingMinutes} min</dd>
        </dl>
      </section>

      <section aria-labelledby="dimensions-heading" className="flex flex-col gap-4">
        <h2 id="dimensions-heading" className="text-sm font-semibold">
          Dimensions
        </h2>
        <ul className="flex flex-col gap-4">
          {scores.map((dimension) => (
            <li key={dimension.id} className="flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span>{dimension.label}</span>
                <span className="tabular-nums">{dimension.score}</span>
              </div>
              <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-primary" style={{ width: `${dimension.score}%` }} />
              </div>
              {dimension.deductions.length > 0 && (
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {dimension.deductions.map((deduction) => `${deduction.label} ${deduction.count}`).join(' · ')}
                </p>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
