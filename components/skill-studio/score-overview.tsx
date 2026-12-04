import type { AnalysisReport } from '@/lib/analysis/types';
import { cn } from '@/lib/utils';

function barTone(score: number): string {
  if (score >= 80) return 'bg-primary';
  if (score >= 55) return 'bg-warning';
  return 'bg-destructive';
}

export function ScoreOverview({ report }: { report: AnalysisReport }) {
  const { overall, scores, stats, frontmatter } = report;
  const statRows: Array<[string, string | number]> = [
    ['Words', stats.words],
    ['Sentences', stats.sentences],
    ['Est. tokens', stats.estimatedTokens],
    ['Reading time', `${stats.readingMinutes} min`],
  ];

  return (
    <section aria-labelledby="score-heading" className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
        <div>
          <h2 id="score-heading" className="text-sm font-semibold">
            Quality score
          </h2>
          <p className="mt-1 font-mono text-5xl font-semibold tracking-tight tabular-nums">
            {overall}
            <span className="ml-1 text-base font-normal text-muted-foreground">/ 100</span>
          </p>
          <p className={cn('mt-2 text-xs', frontmatter.valid ? 'text-muted-foreground' : 'text-destructive')}>
            {frontmatter.valid
              ? 'Frontmatter is valid'
              : `Frontmatter needs attention (${frontmatter.errorCount} ${frontmatter.errorCount === 1 ? 'error' : 'errors'})`}
          </p>
        </div>
        <dl className="flex min-w-40 flex-col gap-1 text-xs">
          {statRows.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-3">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="font-mono tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </div>

      <ul className="flex flex-col gap-3">
        {scores.map((dimension) => (
          <li key={dimension.id} className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span>{dimension.label}</span>
              <span className="font-mono tabular-nums">{dimension.score}</span>
            </div>
            <div
              role="meter"
              aria-label={dimension.label}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={dimension.score}
              className="h-1.5 overflow-hidden rounded-full bg-border"
            >
              <div
                className={cn('h-full rounded-full transition-[width] duration-500', barTone(dimension.score))}
                style={{ width: `${dimension.score}%` }}
              />
            </div>
            {dimension.deductions.length > 0 && (
              <p className="text-xs text-muted-foreground">
                {dimension.deductions.map((deduction) => `${deduction.label} ×${deduction.count}`).join(' · ')}
              </p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
