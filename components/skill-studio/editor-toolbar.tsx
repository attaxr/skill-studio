import { ChevronDown, ChevronUp, Eye, PenLine, Redo2, Undo2, type LucideIcon } from 'lucide-react';
import type { EditorMode } from './types';
import { iconButton, segmentedGroup, segmentedItem } from './ui-classes';

const MODES: ReadonlyArray<{ value: EditorMode; label: string; icon: LucideIcon }> = [
  { value: 'edit', label: 'Edit', icon: PenLine },
  { value: 'preview', label: 'Preview', icon: Eye },
];

interface EditorToolbarProps {
  mode: EditorMode;
  onModeChange: (mode: EditorMode) => void;
  onUndo: () => void;
  onRedo: () => void;
  issueCount: number;
  issuePosition: number;
  onPreviousIssue: () => void;
  onNextIssue: () => void;
}

export function EditorToolbar({
  mode,
  onModeChange,
  onUndo,
  onRedo,
  issueCount,
  issuePosition,
  onPreviousIssue,
  onNextIssue,
}: EditorToolbarProps) {
  const canEdit = mode === 'edit';
  const hasIssues = issueCount > 0;

  return (
    <div
      role="toolbar"
      aria-label="Editor"
      className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2 md:px-4"
    >
      <div className="flex items-center gap-1">
        <div role="group" aria-label="Mode" className={segmentedGroup}>
          {MODES.map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              type="button"
              aria-pressed={mode === value}
              onClick={() => onModeChange(value)}
              className={segmentedItem}
            >
              <Icon aria-hidden="true" className="size-4" />
              {label}
            </button>
          ))}
        </div>
        <button type="button" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!canEdit} onClick={onUndo} className={iconButton}>
          <Undo2 aria-hidden="true" className="size-4" />
        </button>
        <button type="button" aria-label="Redo" title="Redo (Ctrl+Shift+Z)" disabled={!canEdit} onClick={onRedo} className={iconButton}>
          <Redo2 aria-hidden="true" className="size-4" />
        </button>
      </div>

      <div className="flex items-center gap-1">
        <p aria-live="polite" className="mr-1 text-xs tabular-nums text-muted-foreground">
          {hasIssues ? `${issuePosition} of ${issueCount} issues` : 'No located issues'}
        </p>
        <button
          type="button"
          aria-label="Previous issue"
          disabled={!canEdit || !hasIssues}
          onClick={onPreviousIssue}
          className={iconButton}
        >
          <ChevronUp aria-hidden="true" className="size-4" />
        </button>
        <button
          type="button"
          aria-label="Next issue"
          disabled={!canEdit || !hasIssues}
          onClick={onNextIssue}
          className={iconButton}
        >
          <ChevronDown aria-hidden="true" className="size-4" />
        </button>
      </div>
    </div>
  );
}
