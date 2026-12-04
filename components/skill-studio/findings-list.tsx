import type { Finding, Severity, TextFix } from '@/lib/analysis/types';
import { cn } from '@/lib/utils';
import { buttonSmall } from './ui-classes';

const SEVERITY_STYLES: Record<Severity, { label: string; className: string }> = {
  error: { label: 'Error', className: 'bg-destructive/10 text-destructive' },
  warning: { label: 'Warning', className: 'bg-warning/30 text-warning-foreground' },
  suggestion: { label: 'Tip', className: 'bg-muted text-muted-foreground' },
};

interface FindingsListProps {
  findings: Finding[];
  onFocus: (from: number, to?: number) => void;
  onApply: (fix: TextFix) => void;
}

export function FindingsList({ findings, onFocus, onApply }: FindingsListProps) {
  if (findings.length === 0) {
    return <p className="text-sm text-muted-foreground">Nothing to review in this view.</p>;
  }

  return (
    <ul className="flex flex-col divide-y divide-border">
      {findings.map((finding) => {
        const { from, to, fix } = finding;
        const severity = SEVERITY_STYLES[finding.severity];
        return (
          <li key={finding.id} className="flex flex-col gap-2 py-3">
            <div className="flex items-start gap-2">
              <span className={cn('mt-0.5 shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium', severity.className)}>
                {severity.label}
              </span>
              <p className="min-w-0 text-sm font-medium text-pretty">{finding.title}</p>
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">{finding.explanation}</p>
            {finding.excerpt && (
              <code className="block truncate rounded bg-card px-2 py-1 font-mono text-xs">{finding.excerpt}</code>
            )}
            <p className="text-xs leading-relaxed">{finding.suggestion}</p>
            {(from !== undefined || fix) && (
              <div className="flex flex-wrap gap-2">
                {from !== undefined && (
                  <button type="button" onClick={() => onFocus(from, to)} className={buttonSmall}>
                    Show in editor
                  </button>
                )}
                {fix && (
                  <button type="button" onClick={() => onApply(fix)} className={buttonSmall}>
                    {fix.label}
                  </button>
                )}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
