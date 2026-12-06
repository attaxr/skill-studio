'use client';

import { CircleAlert, Lightbulb, Sparkles, TriangleAlert, type LucideIcon } from 'lucide-react';
import { Button } from '@ui-sdk/react/button';
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@ui-sdk/react/collapsible';
import { findingKey, type Finding, type Severity, type TextFix } from '@/lib/analysis';
import { cn } from '@/lib/utils';

export const SEVERITY: Record<Severity, { label: string; icon: LucideIcon; tone: string }> = {
  error: { label: 'Must fix', icon: CircleAlert, tone: 'text-destructive' },
  warning: { label: 'Should fix', icon: TriangleAlert, tone: 'text-warning' },
  suggestion: { label: 'Suggestion', icon: Lightbulb, tone: 'text-muted-foreground' },
};

const SPLIT_RULES = new Set(['skill-length', 'long-document']);

// The name stays as the author wrote it, so its findings never get a rewrite.
export const canSuggest = (finding: Finding) =>
  !finding.fix && finding.from !== undefined && !SPLIT_RULES.has(finding.rule) && !finding.rule.startsWith('fm-name');

function sourceLine(finding: Finding): string | null {
  if (finding.source !== 'ai') return null;
  return finding.confidence ? `AI review · ${finding.confidence} confidence` : 'AI review';
}

interface FindingsListProps {
  findings: Finding[];
  onShow: (finding: Finding) => void;
  onApply: (fixes: TextFix[]) => void;
  onDismiss: (finding: Finding) => void;
  /** Offered on findings that ask to move detail into reference files. */
  split?: { running: boolean; onRun: () => void };
  /** Asks the AI for a rewrite of the flagged passage, using the whole skill as context. */
  suggest?: { pending: ReadonlySet<string>; onRun: (finding: Finding) => void };
}

export function FindingsList({ findings, onShow, onApply, onDismiss, split, suggest }: FindingsListProps) {
  if (findings.length === 0) {
    return <p className="py-6 text-center text-sm text-muted-foreground">Nothing to fix here.</p>;
  }

  return (
    <ul className="flex flex-col divide-y divide-border">
      {findings.map((finding) => {
        const { label, icon: Icon, tone } = SEVERITY[finding.severity];
        const source = sourceLine(finding);
        // The fix preview already quotes the text, and a one-character range is only a position marker.
        const showExcerpt =
          finding.excerpt !== undefined && finding.excerpt.trim().length > 2 && !finding.fix?.original.includes(finding.excerpt);
        return (
          <li key={finding.id} className="flex flex-col gap-2 py-3.5 first:pt-1">
            <div className="flex items-start gap-2.5">
              <Icon aria-hidden="true" className={cn('mt-0.5 size-4 shrink-0', tone)} />
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <p className="text-sm font-medium text-pretty text-foreground">{finding.title}</p>
                <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
                  <span className={tone}>{label}</span>
                  {source && (
                    <>
                      <span aria-hidden="true">·</span>
                      <Sparkles aria-hidden="true" className="size-3" />
                      {source}
                    </>
                  )}
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2 pl-6.5">
              {showExcerpt && (
                <p className="border-l-2 border-border pl-2.5 font-mono text-xs leading-relaxed break-words text-foreground/80">
                  {finding.excerpt}
                </p>
              )}
              <p className="text-sm leading-relaxed text-foreground">{finding.suggestion}</p>
              {finding.fix && finding.fix.insert !== finding.fix.original && (
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {finding.fix.original ? (
                    <>
                      <del className="bg-destructive/10 text-destructive">{finding.fix.original.trim() || '␣'}</del>
                      {' → '}
                    </>
                  ) : (
                    'Adds '
                  )}
                  <ins className="bg-success/10 text-success no-underline">{finding.fix.insert.trim() || '(removed)'}</ins>
                </p>
              )}
              <Collapsible>
                <CollapsibleTrigger className="h-auto border-0 bg-transparent px-0 text-xs text-muted-foreground underline-offset-4 hover:bg-transparent hover:text-foreground hover:underline">
                  Why?
                </CollapsibleTrigger>
                <CollapsiblePanel className="pt-1 text-xs leading-relaxed text-muted-foreground">
                  {finding.explanation}
                </CollapsiblePanel>
              </Collapsible>
              <div className="flex flex-wrap gap-1.5">
                {finding.fix && (
                  <Button data-size="sm" data-variant="solid" onClick={() => onApply([finding.fix!])}>
                    {finding.fix.label}
                  </Button>
                )}
                {finding.fixes && finding.fixes.length > 0 && (
                  <Button data-size="sm" data-variant="solid" onClick={() => onApply(finding.fixes!)}>
                    Replace {finding.fixes.length} dashes
                  </Button>
                )}
                {split && SPLIT_RULES.has(finding.rule) && (
                  <Button data-size="sm" data-variant="solid" disabled={split.running} onClick={split.onRun}>
                    <Sparkles aria-hidden="true" className="size-4" />
                    {split.running ? 'Splitting…' : 'Split into reference files'}
                  </Button>
                )}
                {suggest && canSuggest(finding) && (
                  <Button
                    data-size="sm"
                    data-variant="solid"
                    disabled={suggest.pending.has(findingKey(finding))}
                    onClick={() => suggest.onRun(finding)}
                  >
                    <Sparkles aria-hidden="true" className="size-4" />
                    {suggest.pending.has(findingKey(finding)) ? 'Suggesting…' : 'Suggest a fix'}
                  </Button>
                )}
                {finding.from !== undefined && (
                  <Button data-size="sm" onClick={() => onShow(finding)}>
                    Show in text
                  </Button>
                )}
                <Button data-size="sm" data-variant="ghost" onClick={() => onDismiss(finding)}>
                  Dismiss
                </Button>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
