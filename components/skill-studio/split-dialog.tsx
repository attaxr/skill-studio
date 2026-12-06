'use client';

import { useState } from 'react';
import { FileText, X } from 'lucide-react';
import { Button } from '@ui-sdk/react/button';
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@ui-sdk/react/collapsible';
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@ui-sdk/react/dialog';
import type { SplitProposal } from '@/lib/skills/split';

const lineCount = (text: string) => text.split('\n').length;

interface SplitDialogProps {
  proposal: (SplitProposal & { provider: string }) | null;
  currentLines: number;
  onApply: (proposal: SplitProposal) => Promise<void>;
  onCancel: () => void;
}

export function SplitDialog({ proposal, currentLines, onApply, onCancel }: SplitDialogProps) {
  const [isApplying, setIsApplying] = useState(false);

  async function apply() {
    if (!proposal) return;
    setIsApplying(true);
    try {
      await onApply(proposal);
    } finally {
      setIsApplying(false);
    }
  }

  return (
    <Dialog open={proposal !== null} onOpenChange={(open) => !open && onCancel()}>
      <DialogBackdrop />
      <DialogContent className="w-[min(44rem,calc(100vw-2rem))]">
        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <DialogTitle>Split into reference files</DialogTitle>
            <DialogDescription className="text-sm text-muted-foreground">
              {proposal &&
                `${proposal.provider} moved detail out of SKILL.md: ${currentLines} lines down to ${lineCount(proposal.skill)}. Applying replaces the editor text, which you can undo, and saves the new files.`}
            </DialogDescription>
          </div>
          <DialogClose data-variant="ghost" aria-label="Close" className="size-8 shrink-0 px-0">
            <X aria-hidden="true" className="size-4" />
          </DialogClose>
        </div>

        {proposal && (
          <ul className="mt-5 flex max-h-[50dvh] flex-col gap-2 overflow-y-auto">
            {[{ path: 'SKILL.md', content: proposal.skill }, ...proposal.files].map((file) => (
              <li key={file.path} className="rounded-lg border border-border bg-background">
                <Collapsible>
                  <CollapsibleTrigger className="flex h-auto w-full items-center gap-2 border-0 bg-transparent px-3 py-2 text-left hover:bg-muted/50">
                    <FileText aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1 truncate font-mono text-xs">{file.path}</span>
                    <span className="text-xs tabular-nums text-muted-foreground">{lineCount(file.content)} lines</span>
                  </CollapsibleTrigger>
                  <CollapsiblePanel>
                    <pre className="max-h-72 overflow-auto border-t border-border px-3 py-2 font-mono text-xs whitespace-pre-wrap">
                      {file.content}
                    </pre>
                  </CollapsiblePanel>
                </Collapsible>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <DialogClose data-variant="ghost">Cancel</DialogClose>
          <Button data-variant="solid" disabled={isApplying} onClick={() => void apply()}>
            {isApplying ? 'Applying…' : 'Apply split'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
