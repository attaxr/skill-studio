'use client';

import { ChevronDown, ChevronUp, Eye, PenLine, Redo2, Undo2 } from 'lucide-react';
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from '@ui-sdk/react/segmented-control';
import { Toolbar, ToolbarButton, ToolbarSeparator } from '@ui-sdk/react/toolbar';
import { IconButton } from '@/components/ui/icon-button';
import type { EditorMode } from './types';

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
    <div className="z-10 flex flex-wrap items-center justify-between gap-2 border-b border-border bg-background px-3 py-1.5 md:px-4 sticky top-0">
      <SegmentedControl
        aria-label="View"
        value={mode}
        onValueChange={(next) => {
          if (next === 'edit' || next === 'preview') onModeChange(next);
        }}
      >
        <SegmentedControlIndicator />
        <SegmentedControlItem value="edit">
          <PenLine aria-hidden="true" className="size-4" />
          Edit
        </SegmentedControlItem>
        <SegmentedControlItem value="preview">
          <Eye aria-hidden="true" className="size-4" />
          Preview
        </SegmentedControlItem>
      </SegmentedControl>

      <Toolbar aria-label="Editor" className="flex items-center gap-0.5 border-0 bg-transparent p-0">
        <IconButton render={<ToolbarButton />} label="Undo" shortcut="mod+z" disabled={!canEdit} onClick={onUndo}>
          <Undo2 aria-hidden="true" className="size-4" />
        </IconButton>
        <IconButton render={<ToolbarButton />} label="Redo" shortcut="mod+shift+z" disabled={!canEdit} onClick={onRedo}>
          <Redo2 aria-hidden="true" className="size-4" />
        </IconButton>
        <ToolbarSeparator className="mx-1 h-5" />
        <IconButton render={<ToolbarButton />} label="Previous issue" disabled={!canEdit || !hasIssues} onClick={onPreviousIssue}>
          <ChevronUp aria-hidden="true" className="size-4" />
        </IconButton>
        <span aria-live="polite" className="min-w-20 px-1 text-center text-xs tabular-nums text-muted-foreground">
          {hasIssues ? `Issue ${issuePosition} of ${issueCount}` : 'No issues in text'}
        </span>
        <IconButton render={<ToolbarButton />} label="Next issue" disabled={!canEdit || !hasIssues} onClick={onNextIssue}>
          <ChevronDown aria-hidden="true" className="size-4" />
        </IconButton>
      </Toolbar>
    </div>
  );
}
