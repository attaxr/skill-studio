'use client';

import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { Button } from '@ui-sdk/react/button';
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from '@ui-sdk/react/segmented-control';
import { Tabs, TabsIndicator, TabsList, TabsPanel, TabsTab } from '@ui-sdk/react/tabs';
import type { AnalysisReport, Finding, FindingKind, TextFix } from '@/lib/analysis';
import type { SkillFile } from '@/lib/skills/files';
import { cn } from '@/lib/utils';
import { FilesPanel } from './files-panel';
import { FindingsList } from './findings-list';
import { OutlinePanel } from './outline-panel';
import { ScoreOverview } from './score-overview';
import type { AiReviewState, SectionActions } from './types';

type Tab = 'issues' | 'outline' | 'files' | 'score';
type KindFilter = 'all' | FindingKind;

const KIND_FILTERS: ReadonlyArray<{ value: KindFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'objective', label: 'Rules' },
  { value: 'subjective', label: 'Style' },
];

export interface AiControl {
  state: AiReviewState;
  isStale: boolean;
  /** Resolves when the review finishes, so the button shows its own pending state. */
  onRun: () => Promise<void>;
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
  split: { running: boolean; onRun: () => void };
  suggest: { pending: ReadonlySet<string>; onRun: (finding: Finding) => void };
  files: {
    files: SkillFile[] | undefined;
    saveFiles: (files: SkillFile[]) => Promise<unknown>;
    removeFile: (path: string) => Promise<unknown>;
  };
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
  split,
  suggest,
  files: bundled,
}: AnalysisPanelProps) {
  const [tab, setTab] = useState<Tab>('issues');
  const [kindFilter, setKindFilter] = useState<KindFilter>('all');

  const counts: Record<KindFilter, number> = {
    all: findings.length,
    objective: findings.filter((finding) => finding.kind === 'objective').length,
    subjective: findings.filter((finding) => finding.kind === 'subjective').length,
  };
  const visible = kindFilter === 'all' ? findings : findings.filter((finding) => finding.kind === kindFilter);
  const fixes = findings.flatMap((finding) => finding.fixes ?? (finding.fix ? [finding.fix] : []));

  return (
    <aside
      aria-label="Skill analysis"
      className="flex h-full min-w-0 flex-col overflow-x-hidden overflow-y-auto bg-card/40 [scrollbar-width:thin]"
    >
      <Tabs value={tab} onValueChange={(next) => next && setTab(next as Tab)} className="flex flex-col">
        <TabsList
          aria-label="Analysis"
          className="sticky top-0 z-10 flex overflow-x-auto bg-background px-1 [scrollbar-width:none] *:data-[slot=tabs-tab]:flex-1 *:data-[slot=tabs-tab]:justify-center *:data-[slot=tabs-tab]:px-1"
        >
          <TabsTab value="issues">
            Issues
            <CountBadge active={tab === 'issues'}>{findings.length}</CountBadge>
          </TabsTab>
          <TabsTab value="outline">
            Outline
            <CountBadge active={tab === 'outline'}>{report.outline.length}</CountBadge>
          </TabsTab>
          <TabsTab value="files">
            Files
            <CountBadge active={tab === 'files'}>{bundled.files?.length ?? 0}</CountBadge>
          </TabsTab>
          <TabsTab value="score">
            Score
            <CountBadge active={tab === 'score'}>{report.overall}</CountBadge>
          </TabsTab>
          <TabsIndicator />
        </TabsList>

        <TabsPanel value="issues" className="flex flex-col gap-5 p-4 md:p-5">
          <AiReviewCard ai={ai} />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <SegmentedControl
              aria-label="Show"
              value={kindFilter}
              onValueChange={(next) => next && setKindFilter(next as KindFilter)}
            >
              <SegmentedControlIndicator />
              {KIND_FILTERS.map((filter) => (
                <SegmentedControlItem key={filter.value} value={filter.value}>
                  {filter.label}
                  <CountBadge active={kindFilter === filter.value}>{counts[filter.value]}</CountBadge>
                </SegmentedControlItem>
              ))}
            </SegmentedControl>
            {fixes.length > 1 && (
              <Button data-size="sm" onClick={() => onApplyFixes(fixes)}>
                Fix all {fixes.length}
              </Button>
            )}
          </div>

          <FindingsList findings={visible} onShow={onShow} onApply={onApplyFixes} onDismiss={onDismiss} split={split} suggest={suggest} />

          {dismissedCount > 0 && (
            <Button data-size="sm" data-variant="ghost" className="self-start" onClick={onRestore}>
              Restore {dismissedCount} dismissed
            </Button>
          )}
        </TabsPanel>

        <TabsPanel value="outline" className="p-4 md:p-5">
          <OutlinePanel outline={report.outline} sections={report.sections} actions={sectionActions} />
        </TabsPanel>

        <TabsPanel value="files" className="p-4 md:p-5">
          <FilesPanel files={bundled.files} onSave={bundled.saveFiles} onRemove={bundled.removeFile} />
        </TabsPanel>

        <TabsPanel value="score" className="p-4 md:p-5">
          <ScoreOverview report={report} />
        </TabsPanel>
      </Tabs>
    </aside>
  );
}

function CountBadge({ children, active }: { children: number; active: boolean }) {
  return (
    <span
      data-slot="badge"
      className={cn(
        'ml-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-xs font-medium tabular-nums',
        active ? 'bg-primary text-primary-foreground' : 'bg-foreground/10 text-foreground',
      )}
    >
      {children}
    </span>
  );
}

function AiReviewCard({ ai }: { ai: AiControl }) {
  const { state, isStale, onRun } = ai;

  let message = 'Checks the whole skill for unclear steps, conflicting rules and filler. Uses your AI provider.';
  if (state.status === 'done') {
    const count = `${state.count} ${state.count === 1 ? 'issue' : 'issues'}`;
    message = isStale ? `Found ${count}. You have edited the skill since then.` : `Found ${count}. They are in the list below.`;
  }

  return (
    <section aria-labelledby="ai-review-heading" className="flex flex-col gap-2 rounded-lg border border-border bg-background p-3">
      <div className="flex items-center justify-between gap-2">
        <h2 id="ai-review-heading" className="flex items-center gap-1.5 text-sm font-semibold">
          <Sparkles aria-hidden="true" className="size-4 text-primary" />
          AI review
        </h2>
        <Button data-size="sm" onClick={onRun}>
          {state.status === 'done' ? 'Review again' : 'Review'}
        </Button>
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
