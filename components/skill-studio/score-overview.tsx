import { Meter, MeterIndicator, MeterLabel, MeterTrack, MeterValue } from '@ui-sdk/react/meter';
import type { AnalysisReport } from '@/lib/analysis';

interface ScoreOverviewProps {
  report: AnalysisReport;
}

function frontmatterSummary({ present, valid, errorCount }: AnalysisReport['frontmatter']): string {
  if (!present) return 'No frontmatter. Agents cannot find this skill without a name and description.';
  if (valid) return 'Frontmatter is valid.';
  return `Frontmatter has ${errorCount} ${errorCount === 1 ? 'error' : 'errors'}. See Issues.`;
}

function gradeLabel(grade: number): string {
  if (grade <= 8) return 'Easy to follow';
  if (grade <= 12) return 'Plain';
  if (grade <= 15) return 'Dense';
  return 'Hard to follow';
}

export function ScoreOverview({ report }: ScoreOverviewProps) {
  const { overall, stats, frontmatter, scores } = report;
  const readability = stats.readability;

  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="quality-heading" className="flex flex-col gap-2">
        <h2 id="quality-heading" className="text-sm font-semibold">
          Overall score
        </h2>
        <p className="text-4xl font-semibold tabular-nums">
          {overall}
          <span className="text-base font-normal text-muted-foreground"> / 100</span>
        </p>
        <p className="text-sm text-muted-foreground">{frontmatterSummary(frontmatter)}</p>
      </section>

      <section aria-labelledby="dimensions-heading" className="flex flex-col gap-4">
        <h2 id="dimensions-heading" className="text-sm font-semibold">
          By area
        </h2>
        <ul className="flex flex-col gap-4">
          {scores.map((dimension) => (
            <li key={dimension.id} className="flex flex-col gap-1">
              <Meter value={dimension.score} className="min-w-0">
                <MeterLabel className="font-normal">{dimension.label}</MeterLabel>
                <MeterValue className="tabular-nums">{dimension.score}</MeterValue>
                <MeterTrack>
                  <MeterIndicator />
                </MeterTrack>
              </Meter>
              {dimension.deductions.length > 0 && (
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {dimension.deductions.map((deduction) => `${deduction.label} (${deduction.count})`).join(' · ')}
                </p>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="stats-heading" className="flex flex-col gap-3">
        <h2 id="stats-heading" className="text-sm font-semibold">
          Text
        </h2>
        <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 text-sm">
          {readability && (
            <>
              <dt className="text-muted-foreground">Reading level</dt>
              <dd className="text-right tabular-nums">
                Grade {readability.grade.toFixed(1)} · {gradeLabel(readability.grade)}
              </dd>
              <dt className="text-muted-foreground">Words per sentence</dt>
              <dd className="text-right tabular-nums">{readability.wordsPerSentence.toFixed(1)}</dd>
            </>
          )}
          <dt className="text-muted-foreground">Words</dt>
          <dd className="text-right tabular-nums">{stats.words}</dd>
          <dt className="text-muted-foreground">Estimated tokens</dt>
          <dd className="text-right tabular-nums">{stats.estimatedTokens}</dd>
          <dt className="text-muted-foreground">Reading time</dt>
          <dd className="text-right tabular-nums">{stats.readingMinutes} min</dd>
        </dl>
        {readability && (
          <p className="text-xs leading-relaxed text-muted-foreground">
            Reading level uses the Flesch–Kincaid formula on prose only; code and frontmatter are left out. Aim for grade 12 or lower.
          </p>
        )}
      </section>
    </div>
  );
}
