'use client';

import Link from 'next/link';
import { Check, CircleAlert, Loader2, Minus, Undo2, X } from 'lucide-react';
import { Button } from '@ui-sdk/react/button';
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@ui-sdk/react/collapsible';
import { Drawer, DrawerClose, DrawerContent, DrawerDescription, DrawerTitle } from '@ui-sdk/react/drawer';
import {
  Timeline,
  TimelineConnector,
  TimelineDescription,
  TimelineItem,
  TimelineMarker,
  TimelineTime,
  TimelineTitle,
} from '@ui-sdk/react/timeline';
import type { AppliedFix } from '@/lib/skills/fix-all';
import { cn } from '@/lib/utils';

export interface TimelineFix extends AppliedFix {
  key: string;
  undone: boolean;
}

export interface FixRun {
  skillId: string;
  slug: string;
  status: 'fixing' | 'fixed' | 'unchanged' | 'failed';
  at: Date;
  original: string;
  content: string;
  fixes: TimelineFix[];
  note?: string;
}

const SHOWN_FIXES = 4;
const clip = (text: string, length = 140) => {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > length ? `${flat.slice(0, length - 1)}…` : flat;
};
const plural = (count: number, one: string, many = `${one}es`) => `${count} ${count === 1 ? one : many}`;

const STATUS = {
  fixing: { icon: Loader2, tone: 'bg-primary text-primary-foreground [&_svg]:animate-spin motion-reduce:[&_svg]:animate-none', label: 'Fixing…' },
  fixed: { icon: Check, tone: 'bg-success text-white', label: '' },
  unchanged: { icon: Minus, tone: 'bg-muted text-muted-foreground', label: 'Nothing to fix' },
  failed: { icon: CircleAlert, tone: 'bg-destructive text-white', label: 'Failed' },
} as const;

interface FixTimelineProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  runs: FixRun[];
  total: number;
  running: boolean;
  pending: ReadonlySet<string>;
  onUndoFix: (run: FixRun, fix: TimelineFix) => void;
  onUndoAll: (run: FixRun) => void;
}

function FixRow({ fix, busy, onUndo }: { fix: TimelineFix; busy: boolean; onUndo: () => void }) {
  return (
    <li className={cn('flex flex-col gap-1 rounded-md border border-border bg-background p-2', fix.undone && 'opacity-60')}>
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 text-xs font-medium">
          {fix.issue}
          <span className="ml-1.5 rounded bg-foreground/10 px-1 py-px text-[0.6875rem] font-normal text-muted-foreground">
            {fix.source === 'ai' ? 'AI' : 'Built-in'}
          </span>
        </p>
        {fix.undone ? (
          <span className="shrink-0 text-xs text-muted-foreground">Undone</span>
        ) : (
          <Button data-size="sm" data-variant="ghost" disabled={busy} onClick={onUndo} className="h-6 shrink-0 px-1.5 text-xs">
            <Undo2 aria-hidden="true" className="size-3.5" />
            Undo
          </Button>
        )}
      </div>
      <p className="font-mono text-xs leading-relaxed break-words">
        {fix.original.trim() && <del className="bg-destructive/10 text-destructive">{clip(fix.original)}</del>}
        {fix.original.trim() && ' → '}
        <ins className="bg-success/10 text-success no-underline">{clip(fix.insert) || '(removed)'}</ins>
      </p>
    </li>
  );
}

/** A live record of Fix all: each skill as it is fixed, what changed, and a way to take any of it back. */
export function FixTimeline({ open, onOpenChange, runs, total, running, pending, onUndoFix, onUndoAll }: FixTimelineProps) {
  const finished = runs.filter((run) => run.status !== 'fixing').length;
  const fixedCount = runs.reduce((sum, run) => sum + run.fixes.length, 0);

  return (
    <Drawer open={open} onOpenChange={onOpenChange} side="right" modal={false}>
      <DrawerContent className="w-[min(34rem,100vw)] max-w-none gap-0 p-0">
        <header className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
          <div className="flex min-w-0 flex-col gap-0.5">
            <DrawerTitle className="text-base font-semibold">Fix all</DrawerTitle>
            <DrawerDescription className="text-sm text-muted-foreground" aria-live="polite">
              {running ? `Fixing ${finished} of ${total} skills…` : `Checked ${finished} skills, ${plural(fixedCount, 'fix')} applied.`}
            </DrawerDescription>
          </div>
          <DrawerClose data-variant="ghost" aria-label="Close" className="size-8 shrink-0 px-0">
            <X aria-hidden="true" className="size-4" />
          </DrawerClose>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          <Timeline aria-label="Fixed skills" className="flex flex-col">
            {runs.map((run) => {
              const status = STATUS[run.status];
              const Icon = status.icon;
              const busy = pending.has(run.skillId);
              const active = run.fixes.filter((fix) => !fix.undone);
              const rest = run.fixes.slice(SHOWN_FIXES);
              return (
                <TimelineItem
                  key={run.skillId}
                  value={run.skillId}
                  status={run.status === 'fixing' ? 'current' : 'complete'}
                  className="relative grid grid-cols-[1.5rem_1fr] gap-x-3 pb-5 data-last:pb-0"
                >
                  <TimelineMarker className={cn('z-10 flex size-6 items-center justify-center rounded-full', status.tone)}>
                    <Icon aria-hidden="true" className="size-3.5" />
                  </TimelineMarker>
                  <TimelineConnector className="absolute top-6 bottom-0 left-3 w-px -translate-x-1/2 bg-border data-last:hidden" />
                  <div className="col-start-2 flex min-w-0 flex-col gap-1.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <TimelineTitle className="min-w-0 truncate text-sm font-medium">
                        <Link href={`/skills/${run.skillId}`} className="no-underline hover:underline">
                          {run.slug}
                        </Link>
                      </TimelineTitle>
                      <TimelineTime dateTime={run.at.toISOString()} className="shrink-0 text-xs text-muted-foreground tabular-nums">
                        {run.at.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                      </TimelineTime>
                    </div>
                    <TimelineDescription className="flex flex-col gap-2 text-xs text-muted-foreground">
                      <span>{status.label || `${plural(run.fixes.length, 'fix')}${run.note ? `. ${run.note}` : ''}`}</span>
                      {run.status === 'failed' && run.note && <span>{run.note}</span>}
                    </TimelineDescription>
                    {run.fixes.length > 0 && (
                      <>
                        <ul className="flex flex-col gap-1.5">
                          {run.fixes.slice(0, SHOWN_FIXES).map((fix) => (
                            <FixRow key={fix.key} fix={fix} busy={busy} onUndo={() => onUndoFix(run, fix)} />
                          ))}
                        </ul>
                        {rest.length > 0 && (
                          <Collapsible>
                            <CollapsibleTrigger data-variant="ghost" className="h-7 px-1.5 text-xs">
                              Show {plural(rest.length, 'more fix', 'more fixes')}
                            </CollapsibleTrigger>
                            <CollapsiblePanel>
                              <ul className="mt-1.5 flex flex-col gap-1.5">
                                {rest.map((fix) => (
                                  <FixRow key={fix.key} fix={fix} busy={busy} onUndo={() => onUndoFix(run, fix)} />
                                ))}
                              </ul>
                            </CollapsiblePanel>
                          </Collapsible>
                        )}
                        {active.length > 1 && (
                          <Button data-size="sm" disabled={busy} onClick={() => onUndoAll(run)} className="self-start">
                            <Undo2 aria-hidden="true" className="size-4" />
                            Undo all {active.length} in {run.slug}
                          </Button>
                        )}
                      </>
                    )}
                  </div>
                </TimelineItem>
              );
            })}
          </Timeline>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
