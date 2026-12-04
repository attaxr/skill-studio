'use client';

import { useState } from 'react';
import type { AnalysisReport, Severity } from '@/lib/analysis/types';
import { cn } from '@/lib/utils';
import { FindingsList } from './findings-list';
import { OutlinePanel } from './outline-panel';
import { ScoreOverview } from './score-overview';
import type { EditorActions, SectionActions } from './types';
import { buttonSmall } from './ui-classes';

type Filter = 'all' | Severity;

const FILTERS: ReadonlyArray<{ value: Filter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'error', label: 'Errors' },
  { value: 'warning', label: 'Warnings' },
  { value: 'suggestion', label: 'Tips' },
];

interface AnalysisPanelProps {
  report: AnalysisReport;
  editor: EditorActions;
  sectionActions: SectionActions;
}

export function AnalysisPanel({ report, editor, sectionActions }: AnalysisPanelProps) {
  const [filter, setFilter] = useState<Filter>('all');
  const fixes = report.findings.flatMap((finding) => (finding.fix ? [finding.fix] : []));
  const visibleFindings =
    filter === 'all' ? report.findings : report.findings.filter((finding) => finding.severity === filter);

  return (
    <aside
      aria-label="Skill analysis"
      className="flex min-w-0 flex-col gap-8 border-t border-border bg-muted/40 p-4 md:p-6 xl:sticky xl:top-0 xl:max-h-dvh xl:overflow-y-auto xl:border-t-0 xl:border-l"
    >
      <ScoreOverview report={report} />

      <section aria-labelledby="findings-heading" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="findings-heading" className="text-sm font-semibold">
            Findings
          </h2>
          {fixes.length > 0 && (
            <button type="button" onClick={() => editor.applyChanges(fixes)} className={buttonSmall}>
              Apply {fixes.length} {fixes.length === 1 ? 'fix' : 'fixes'}
            </button>
          )}
        </div>

        <div role="group" aria-label="Filter findings by severity" className="flex flex-wrap gap-1">
          {FILTERS.map((option) => {
            const count =
              option.value === 'all'
                ? report.findings.length
                : report.findings.filter((finding) => finding.severity === option.value).length;
            const isPressed = filter === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={isPressed}
                onClick={() => setFilter(option.value)}
                className={cn(
                  buttonSmall,
                  'tabular-nums',
                  isPressed && 'border-primary/40 bg-primary/10 text-foreground',
                )}
              >
                {option.label} {count}
              </button>
            );
          })}
        </div>

        <FindingsList findings={visibleFindings} onFocus={editor.focusRange} onApply={(fix) => editor.applyChanges([fix])} />
      </section>

      <OutlinePanel outline={report.outline} sections={report.sections} actions={sectionActions} />
    </aside>
  );
}
