import type { Finding, Severity, TextFix } from '@/lib/analysis';
import { cn } from '@/lib/utils';
import { buttonGhost, buttonSmall } from './ui-classes';

const SEVERITY_LABELS: Record<Severity, string> = {
  error: 'Error',
  warning: 'Warning',
  suggestion: 'Tip',
};

const SEVERITY_DOTS: Record<Severity, string> = {
  error: 'bg-destructive',
  warning: 'bg-chart-4',
  suggestion: 'bg-muted-foreground',
};

const KIND_LABELS = {
  objective: 'Objective',
  subjective: 'Recommendation',
} as const;

const SOURCE_LABELS = {
  rule: 'Rules',
  ai: 'AI review',
} as const;

function metaLine(finding: Finding): string {
  const parts: string[] = [];
  parts.push(KIND_LABELS[finding.kind ?? 'subjective']);
  parts.push(SOURCE_LABELS[finding.source ?? 'rule']);
  if (finding.confidence) parts.push(`${finding.confidence} confidence`);
  return parts.join(' · ');
}

interface FindingsListProps {
  findings: Finding[];
  onShow: (finding: Finding) => void;
  onApply: (fix: TextFix) => void;
  onDismiss: (finding: Finding) => void;
}

export function FindingsList({ findings, onShow, onApply, onDismiss }: FindingsListProps) {
  if (findings.length === 0) {
    return <p className="text-sm text-muted-foreground">Nothing to review here.</p>;
  }

  return (
    <ul className="flex flex-col divide-y divide-border">
      {findings.map((finding) => {
        const hasLocation = finding.from !== undefined;
        return (
          <li key={finding.id} className="flex flex-col gap-2 py-4 first:pt-0 last:pb-0">
            <div className="flex items-start gap-2.5">
              <span aria-hidden="true" className={cn('mt-1.5 size-2 shrink-0 rounded-full', SEVERITY_DOTS[finding.severity])} />
              <div className="min-w-0 flex-1">
                <p className="text-xs text-muted-foreground">
                  {SEVERITY_LABELS[finding.severity]} · {metaLine(finding)}
                </p>
                <p className="text-sm font-medium text-pretty">{finding.title}</p>
              </div>
            </div>
            <p className="pl-[1.125rem] text-sm leading-relaxed text-muted-foreground">{finding.explanation}</p>
            {finding.excerpt && (
              <p className="ml-[1.125rem] border-l-2 border-border pl-3 font-mono text-xs leading-relaxed break-words text-foreground/80">
                {finding.excerpt}
              </p>
            )}
            <p className="pl-[1.125rem] text-sm leading-relaxed">{finding.suggestion}</p>
            <div className="flex flex-wrap gap-2 pl-[1.125rem]">
              {hasLocation && (
                <button type="button" onClick={() => onShow(finding)} className={buttonSmall}>
                  Show in editor
                </button>
              )}
              {finding.fix && (
                <button type="button" onClick={() => onApply(finding.fix!)} className={buttonSmall}>
                  {finding.fix.label}
                </button>
              )}
              <button type="button" onClick={() => onDismiss(finding)} className={buttonGhost}>
                Dismiss
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
