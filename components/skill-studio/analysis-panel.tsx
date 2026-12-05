'use client';

import { useState, type KeyboardEvent } from 'react';
import type { AnalysisReport, Finding, FindingKind, TextFix } from '@/lib/analysis';
import { OutlinePanel } from './outline-panel';
import { FindingsList } from './findings-list';
import { ScoreOverview } from './score-overview';
import type { AiReviewState, SectionActions } from './types';
import { buttonGhost, buttonSecondary, buttonSmall, segmentedGroup, segmentedItem } from './ui-classes';

type Tab = 'review' | 'outline' | 'quality';
type KindFilter = 'all' | FindingKind;

const TABS: ReadonlyArray<{ value: Tab; label: string }> = [
  { value: 'review', label: 'Review' },
  { value: 'outline', label: 'Outline' },
  { value: 'quality', label: 'Quality' },
];

const KIND_FILTERS: ReadonlyArray<{ value: KindFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'objective', label: 'Objective' },
  { value: 'subjective', label: 'Recommendations' },
];

export interface AiControl {
  state: AiReviewState;
  isStale: boolean;
  onRun: () => void;
}

interface AnalysisPanelProps {
  report: AnalysisReport;
  findings: Finding[];
  dismissedCount: number;
  sectionActions: SectionActions;
  ai: AiControl;
  onApplyFixes: (fixes: TextFix[]) => void;
  onShow: (finding: Finding) => void;
  onDismiss: (finding: Finding) => void;
  onRestore: () => void;
}

export function AnalysisPanel({
  report,
  findings,
  dismissedCount,
  sectionActions,
  ai,
  onApplyFixes,
  onShow,
  onDismiss,
  onRestore,
}: AnalysisPanelProps) {
  const [tab, setTab] = useState<Tab>('review');
  const [kindFilter, setKindFilter] = useState<KindFilter>('all');

  const objectiveCount = findings.filter((finding) => finding.kind === 'objective').length;
  const subjectiveCount = findings.length - objectiveCount;
  const visible = kindFilter === 'all' ? findings : findings.filter((finding) => finding.kind === kindFilter);
  const fixes = findings.flatMap((finding) => (finding.fix ? [finding.fix] : []));
  const counts: Record<KindFilter, number> = {
    all: findings.length,
    objective: objectiveCount,
    subjective: subjectiveCount,
  };

  function handleTabKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    const index = TABS.findIndex((item) => item.value === tab);
    const step = event.key === 'ArrowRight' ? 1 : TABS.length - 1;
    const next = TABS[(index + step) % TABS.length];
    setTab(next.value);
    document.getElementById(`tab-${next.value}`)?.focus();
  }

  return (
    <aside
      aria-label="Skill analysis"
      className="flex min-w-0 flex-col border-t border-border xl:sticky xl:top-0 xl:h-dvh xl:overflow-y-auto xl:border-t-0 xl:border-l"
    >
      <div
        role="tablist"
        aria-label="Analysis sections"
        onKeyDown={handleTabKeyDown}
        className="sticky top-0 z-10 flex gap-1 border-b border-border bg-background px-3 py-2 md:px-4"
      >
        {TABS.map((item) => (
          <button
            key={item.value}
            id={`tab-${item.value}`}
            type="button"
            role="tab"
            aria-selected={tab === item.value}
            aria-controls={`panel-${item.value}`}
            tabIndex={tab === item.value ? 0 : -1}
            onClick={() => setTab(item.value)}
            className={segmentedItem}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div
        id="panel-review"
        role="tabpanel"
        aria-labelledby="tab-review"
        hidden={tab !== 'review'}
        className="flex flex-col gap-5 p-4 md:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground">
            Quality{' '}
            <span className="text-lg font-semibold text-foreground tabular-nums">{report.overall}</span>
            <span className="text-foreground"> / 100</span>
          </p>
          {fixes.length > 0 && (
            <button type="button" onClick={() => onApplyFixes(fixes)} className={buttonSmall}>
              Apply {fixes.length} {fixes.length === 1 ? 'fix' : 'fixes'}
            </button>
          )}
        </div>

        <AiReviewControl ai={ai} />

        <div role="group" aria-label="Filter by type" className="flex flex-wrap gap-2">
          <div className={segmentedGroup}>
            {KIND_FILTERS.map((filter) => (
              <button
                key={filter.value}
                type="button"
                aria-pressed={kindFilter === filter.value}
                onClick={() => setKindFilter(filter.value)}
                className={segmentedItem}
              >
                {filter.label}
                <span className="text-xs tabular-nums text-muted-foreground">{counts[filter.value]}</span>
              </button>
            ))}
          </div>
        </div>

        <FindingsList findings={visible} onShow={onShow} onApply={(fix) => onApplyFixes([fix])} onDismiss={onDismiss} />

        {dismissedCount > 0 && (
          <button type="button" onClick={onRestore} className={`${buttonGhost} self-start`}>
            Restore {dismissedCount} dismissed
          </button>
        )}
      </div>

      <div
        id="panel-outline"
        role="tabpanel"
        aria-labelledby="tab-outline"
        hidden={tab !== 'outline'}
        className="p-4 md:p-5"
      >
        <OutlinePanel outline={report.outline} sections={report.sections} actions={sectionActions} />
      </div>

      <div
        id="panel-quality"
        role="tabpanel"
        aria-labelledby="tab-quality"
        hidden={tab !== 'quality'}
        className="p-4 md:p-5"
      >
        <ScoreOverview report={report} />
      </div>
    </aside>
  );
}

function AiReviewControl({ ai }: { ai: AiControl }) {
  const { state, isStale, onRun } = ai;
  const isRunning = state.status === 'running';

  let message = 'Reads the whole skill for unclear instructions, conflicts, and AI-style wording.';
  if (state.status === 'running') message = 'Reading the whole skill…';
  if (state.status === 'done') {
    const count = `${state.count} ${state.count === 1 ? 'item' : 'items'}`;
    message = isStale ? `Found ${count}. The draft has changed since this review.` : `Found ${count}.`;
  }

  return (
    <section aria-labelledby="ai-review-heading" className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="ai-review-heading" className="text-sm font-semibold">
          AI review
        </h2>
        <button type="button" onClick={onRun} disabled={isRunning} className={buttonSecondary}>
          {state.status === 'done' ? 'Run again' : 'Run AI review'}
        </button>
      </div>
      <p
        role={state.status === 'error' ? 'alert' : 'status'}
        className={state.status === 'error' ? 'text-sm text-destructive' : 'text-sm leading-relaxed text-muted-foreground'}
      >
        {state.status === 'error' ? state.message : message}
      </p>
    </section>
  );
}
