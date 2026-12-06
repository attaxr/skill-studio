"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowUp,
  ChevronDown,
  Sparkles,
  Undo2,
  WandSparkles,
} from "lucide-react";
import { Button } from "@ui-sdk/react/button";
import { Collapsible, CollapsiblePanel } from "@ui-sdk/react/collapsible";
import { Textarea } from "@ui-sdk/react/textarea";
import { composeIntoSkill, enhancePrompt } from "@/app/actions";
import { IconButton } from "@/components/ui/icon-button";
import type { TextChange } from "@/lib/editing/changes";
import type { EditorActions } from "./types";

interface Proposal {
  changes: TextChange[];
  replacesSelection: boolean;
}

interface PromptBarProps {
  documentText: string;
  editor: EditorActions;
  hasSelection: boolean;
  /** Bumped to open the bar and put the cursor in it. */
  focusRequest: number;
  /** Shown directly above the bar, like the actions for the selected text. */
  children?: ReactNode;
}

export function PromptBar({
  documentText,
  editor,
  hasSelection,
  focusRequest,
  children,
}: PromptBarProps) {
  const [prompt, setPrompt] = useState("");
  const [beforeEnhance, setBeforeEnhance] = useState<string | null>(null);
  const [busy, setBusy] = useState<"enhance" | "write" | null>(null);
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(true);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const hasPrompt = prompt.trim() !== "";

  useEffect(() => {
    if (focusRequest === 0) return;
    setOpen(true);
    requestAnimationFrame(() => inputRef.current?.focus());
  }, [focusRequest]);

  async function enhance() {
    if (!hasPrompt || busy) return;
    setBusy("enhance");
    setError(null);
    const result = await enhancePrompt({ prompt, document: documentText });
    setBusy(null);
    if (!result.ok) return setError(result.error);
    setBeforeEnhance(prompt);
    setPrompt(result.data.prompt);
  }

  async function write() {
    if (!hasPrompt || busy) return;
    const { from, to } = editor.insertionRange();
    setBusy("write");
    setError(null);
    setProposal(null);
    const result = await composeIntoSkill({
      prompt,
      document: documentText,
      from,
      to,
    });
    setBusy(null);
    if (!result.ok) return setError(result.error);
    setProposal({
      replacesSelection: from !== to,
      changes: result.data.changes,
    });
  }

  function accept() {
    if (!proposal) return;
    const status = editor.applyChanges(proposal.changes);
    setProposal(null);
    if (status === "stale")
      return setError(
        "The text changed while the AI was writing. Send the request again.",
      );
    setPrompt("");
    setBeforeEnhance(null);
  }

  return (
    <Collapsible
      open={open}
      onOpenChange={setOpen}
      className="pointer-events-none sticky bottom-[max(1rem,env(safe-area-inset-bottom))] z-20 flex flex-col gap-2 px-3 md:px-4"
    >
      {children && (
        <div className="flex justify-end gap-2 has-[>div:first-child:empty]:hidden">
          <div className="min-w-0 flex-1 md:w-[36rem] md:flex-none">
            {children}
          </div>
          {/* Keeps it in line with the bar, beside the toggle button. */}
          <div aria-hidden="true" className="w-11 shrink-0" />
        </div>
      )}
      <div className="flex items-end justify-end gap-2">
        <CollapsiblePanel
          id="prompt-bar"
          keepMounted
          className="pointer-events-auto min-w-0 flex-1 origin-bottom-right rounded-xl border border-border bg-background/95 p-1.5 shadow-lg focus-within:border-ring backdrop-blur transition-[translate,scale,opacity] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] data-[ending-style]:translate-y-2 data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[starting-style]:translate-y-2 data-[starting-style]:scale-95 data-[starting-style]:opacity-0 md:w-[36rem] md:flex-none"
        >
          {proposal && (
            <section
              aria-labelledby="prompt-proposal-title"
              className="mb-2 flex flex-col gap-2 rounded-lg border border-border bg-card p-3"
            >
              <h2
                id="prompt-proposal-title"
                className="flex items-center gap-1.5 text-sm font-semibold"
              >
                <Sparkles aria-hidden="true" className="size-4 text-primary" />
                {proposal.replacesSelection
                  ? "Replaces the selected text"
                  : proposal.changes.length === 1
                    ? "1 edit"
                    : `${proposal.changes.length} edits`}
              </h2>
              <ol className="flex max-h-[40dvh] flex-col gap-2 overflow-y-auto">
                {proposal.changes.map((change) => (
                  <li
                    key={change.from}
                    className="flex flex-col gap-1 rounded-md border border-border p-2 font-mono text-xs leading-relaxed break-words whitespace-pre-wrap"
                  >
                    {change.original.trim() && !proposal.replacesSelection && (
                      <del className="bg-destructive/10 text-destructive">
                        {change.original.trim()}
                      </del>
                    )}
                    <ins className="bg-success/10 text-success no-underline">
                      {change.insert.trim() || "(removed)"}
                    </ins>
                  </li>
                ))}
              </ol>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground">
                  Undo reverts it after you apply.
                </p>
                <div className="flex gap-2">
                  <Button data-size="sm" onClick={() => setProposal(null)}>
                    Discard
                  </Button>
                  <Button data-size="sm" data-variant="solid" onClick={accept}>
                    {proposal.replacesSelection ? "Replace" : "Apply"}
                  </Button>
                </div>
              </div>
            </section>
          )}

          <form
            onSubmit={(event) => {
              event.preventDefault();
              void write();
            }}
            className="flex flex-col gap-1"
          >
            <Textarea
              ref={inputRef}
              aria-label="Ask AI to write into the skill"
              value={prompt}
              onValueChange={(value) => {
                setPrompt(value);
                if (error) setError(null);
              }}
              autoResize
              submitShortcut="enter"
              onSubmit={() => void write()}
              rows={1}
              disabled={busy !== null}
              placeholder={
                hasSelection
                  ? "Describe how to rewrite the selected text"
                  : "Describe what to add, like “a section on handling rate limits”"
              }
              className="max-h-48 min-h-14 w-full resize-none border-0 bg-transparent px-2 pt-1.5 pb-0 shadow-none focus-visible:outline-none"
            />
            <div className="flex items-center justify-end gap-1">
              <p
                role={error ? "alert" : "status"}
                className={
                  error
                    ? "min-w-0 flex-1 truncate px-2 text-xs text-destructive"
                    : "min-w-0 flex-1 truncate px-2 text-xs text-muted-foreground"
                }
              >
                {error ??
                  (busy === "enhance"
                    ? "Enhancing your prompt…"
                    : busy === "write"
                      ? "Writing…"
                      : proposal
                        ? "Edits ready to apply."
                        : "")}
              </p>
              {beforeEnhance !== null && (
                <IconButton
                  label="Undo enhance"
                  onClick={() => {
                    setPrompt(beforeEnhance);
                    setBeforeEnhance(null);
                  }}
                >
                  <Undo2 aria-hidden="true" className="size-4" />
                </IconButton>
              )}
              <IconButton
                label="Enhance prompt"
                disabled={!hasPrompt || busy !== null}
                onClick={enhance}
              >
                <WandSparkles
                  aria-hidden="true"
                  className={
                    busy === "enhance"
                      ? "size-4 animate-pulse text-primary"
                      : "size-4"
                  }
                />
              </IconButton>
              <IconButton
                label="Write into skill"
                shortcut="enter"
                // TooltipTrigger always renders type="button", so submit explicitly.
                onClick={() => void write()}
                disabled={!hasPrompt || busy !== null}
                data-variant="solid"
                className="size-8 px-0"
              >
                <ArrowUp
                  aria-hidden="true"
                  className={
                    busy === "write" ? "size-4 animate-pulse" : "size-4"
                  }
                />
              </IconButton>
            </div>
          </form>
        </CollapsiblePanel>
        <IconButton
          label={open ? "Hide prompt bar" : "Show prompt bar"}
          aria-expanded={open}
          aria-controls="prompt-bar"
          onClick={() => setOpen(!open)}
          data-variant="solid"
          className="pointer-events-auto size-11 shrink-0 rounded-full px-0 shadow-lg transition-[scale] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97]"
        >
          {open ? (
            <ChevronDown aria-hidden="true" className="size-5" />
          ) : (
            <Sparkles aria-hidden="true" className="size-5" />
          )}
        </IconButton>
      </div>
    </Collapsible>
  );
}
