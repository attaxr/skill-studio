'use client';

import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { X } from 'lucide-react';
import { ASSIST_ACTIONS, ASSIST_LABELS, type AssistAction } from '@/lib/ai/assist-actions';
import type { TextChange } from '@/lib/editing/changes';
import { errorMessage } from '@/lib/hooks/use-skills';
import { requestSelectionEdit } from '@/lib/hooks/use-ai-editing';
import { cn } from '@/lib/utils';
import type { EditorActions, TextSelection } from './types';
import { buttonPrimary, buttonSecondary, iconButton } from './ui-classes';

interface Proposal {
  action: AssistAction;
  from: number;
  to: number;
  original: string;
  replacement: string;
}

const FLOATING_PANEL =
  'fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background pb-[env(safe-area-inset-bottom)] shadow-lg md:inset-x-auto md:bottom-6 md:left-1/2 md:w-[min(42rem,calc(100vw-3rem))] md:-translate-x-1/2 md:rounded-lg md:border';

const PENDING_LABEL = 'Working on your selection…';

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
    setPending(action);
    setError(null);
    setProposal(null);
    try {
      const { replacement } = await requestSelectionEdit({
        action,
        selection: selection.text,
        document: documentText,
      });
      setProposal({ action, from: selection.from, to: selection.to, original: selection.text, replacement });
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setPending(null);
    }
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
    if (status === 'stale') {
      setError('The text changed before this suggestion was applied. Select it again to get a new one.');
    }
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
          <h2 id="ai-suggestion-title" className="text-sm font-semibold">
            {ASSIST_LABELS[proposal.action]} suggestion
          </h2>
          <button type="button" onClick={reject} aria-label="Close suggestion" className={iconButton}>
            <X aria-hidden="true" className="size-4" />
          </button>
        </div>

        <div className="mt-4 flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <p className="text-xs font-medium text-muted-foreground">Current</p>
            <p className="font-mono text-sm leading-relaxed break-words whitespace-pre-wrap text-muted-foreground">
              {proposal.original}
            </p>
          </div>
          <div className="flex flex-col gap-1">
            <p className="text-xs font-medium text-muted-foreground">Suggested</p>
            <p className="font-mono text-sm leading-relaxed break-words whitespace-pre-wrap">{proposal.replacement}</p>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button type="button" onClick={reject} className={buttonSecondary}>
            Keep original
          </button>
          <button type="button" onClick={accept} className={buttonPrimary}>
            Accept change
          </button>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">Accepted changes can be undone with Undo or Ctrl+Z.</p>
      </section>
    );
  }

  if (!selection) return null;

  const wordCount = selection.text.trim().split(/\s+/).filter(Boolean).length;

  return (
    <div
      role="toolbar"
      aria-label="AI editing for the selected text"
      className={cn(FLOATING_PANEL, 'flex flex-col gap-3 p-3')}
    >
      <div className="flex items-center justify-between gap-3">
        <p role="status" className="text-sm text-muted-foreground">
          {pending ? PENDING_LABEL : `${wordCount} ${wordCount === 1 ? 'word' : 'words'} selected`}
        </p>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {ASSIST_ACTIONS.map((action) => (
          <button
            key={action}
            type="button"
            disabled={pending !== null}
            onClick={() => suggest(action)}
            className={buttonSecondary}
          >
            {ASSIST_LABELS[action]}
          </button>
        ))}
      </div>
    </div>
  );
}
