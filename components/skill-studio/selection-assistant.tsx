'use client';

import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Sparkles, X } from 'lucide-react';
import { Button } from '@ui-sdk/react/button';
import { Toolbar, ToolbarButton } from '@ui-sdk/react/toolbar';
import { assistSelection } from '@/app/actions';
import { IconButton } from '@/components/ui/icon-button';
import { ASSIST_ACTIONS, ASSIST_LABELS, type AssistAction } from '@/lib/ai/assist-actions';
import type { TextChange } from '@/lib/editing/changes';
import { cn } from '@/lib/utils';
import type { EditorActions, TextSelection } from './types';

interface Proposal {
  action: AssistAction;
  from: number;
  to: number;
  original: string;
  replacement: string;
}

const FLOATING_PANEL =
  // Sits above the prompt bar.
  'fixed inset-x-0 bottom-20 z-40 border-y border-border bg-background shadow-lg md:inset-x-auto md:bottom-24 md:left-1/2 md:w-[min(42rem,calc(100vw-3rem))] md:-translate-x-1/2 md:rounded-lg md:border';

interface SelectionAssistantProps {
  selection: TextSelection | null;
  documentText: string;
  isActive: boolean;
  editor: EditorActions;
}

export function SelectionAssistant({ selection, documentText, isActive, editor }: SelectionAssistantProps) {
  const [pending, setPending] = useState<AssistAction | null>(null);
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [error, setError] = useState<string | null>(null);
  const proposalRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (proposal) proposalRef.current?.focus();
  }, [proposal]);

  if (!isActive) return null;

  async function suggest(action: AssistAction) {
    if (!selection) return;
    const target = selection;
    setPending(action);
    setError(null);
    setProposal(null);
    const result = await assistSelection({ action, selection: target.text, document: documentText });
    setPending(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setProposal({ action, from: target.from, to: target.to, original: target.text, replacement: result.data.replacement });
  }

  function accept() {
    if (!proposal) return;
    const change: TextChange = {
      from: proposal.from,
      to: proposal.to,
      original: proposal.original,
      insert: proposal.replacement,
      label: `AI ${ASSIST_LABELS[proposal.action].toLowerCase()} edit`,
    };
    const status = editor.applyChanges([change]);
    setProposal(null);
    if (status === 'stale') setError('The text changed before this suggestion was applied. Select it again for a new one.');
  }

  function reject() {
    setProposal(null);
    setError(null);
  }

  function handleProposalKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === 'Escape') reject();
  }

  if (proposal) {
    return (
      <section
        ref={proposalRef}
        tabIndex={-1}
        aria-labelledby="ai-suggestion-title"
        onKeyDown={handleProposalKeyDown}
        className={cn(FLOATING_PANEL, 'max-h-[70dvh] overflow-y-auto p-4 focus:outline-none')}
      >
        <div className="flex items-center justify-between gap-3">
          <h2 id="ai-suggestion-title" className="flex items-center gap-1.5 text-sm font-semibold">
            <Sparkles aria-hidden="true" className="size-4 text-primary" />
            {ASSIST_LABELS[proposal.action]}: suggested change
          </h2>
          <IconButton label="Close" onClick={reject}>
            <X aria-hidden="true" className="size-4" />
          </IconButton>
        </div>

        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <div className="flex flex-col gap-1">
            <p className="text-xs font-medium text-muted-foreground">Now</p>
            <p className="rounded-md bg-destructive/5 p-2.5 font-mono text-sm leading-relaxed break-words whitespace-pre-wrap text-foreground/80">
              {proposal.original}
            </p>
          </div>
          <div className="flex flex-col gap-1">
            <p className="text-xs font-medium text-muted-foreground">Suggested</p>
            <p className="rounded-md bg-success/5 p-2.5 font-mono text-sm leading-relaxed break-words whitespace-pre-wrap">
              {proposal.replacement}
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground">Undo reverts an accepted change.</p>
          <div className="flex gap-2">
            <Button onClick={reject}>Keep mine</Button>
            <Button data-variant="solid" onClick={accept}>
              Use suggestion
            </Button>
          </div>
        </div>
      </section>
    );
  }

  if (!selection) return null;

  const wordCount = selection.text.trim().split(/\s+/).filter(Boolean).length;

  return (
    <div className={cn(FLOATING_PANEL, 'flex flex-col gap-2 p-3')}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <p role="status" className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <Sparkles aria-hidden="true" className="size-4 text-primary" />
          {pending
            ? `${ASSIST_LABELS[pending]}: working on your selection…`
            : `Ask AI about ${wordCount} selected ${wordCount === 1 ? 'word' : 'words'}`}
        </p>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
      <Toolbar aria-label="AI edits for the selection" className="flex flex-wrap gap-1.5">
        {ASSIST_ACTIONS.map((action) => (
          <Button
            key={action}
            render={<ToolbarButton />}
            data-size="sm"
            disabled={pending !== null}
            onClick={() => suggest(action)}
          >
            {ASSIST_LABELS[action]}
          </Button>
        ))}
      </Toolbar>
    </div>
  );
}
