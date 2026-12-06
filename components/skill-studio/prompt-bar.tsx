"use client";

import { useEffect, useRef, useState } from "react";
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
  change: TextChange;
  replacesSelection: boolean;
}

/** Blank lines around a block inserted at a cursor, so it never fuses with the paragraph next to it. */
function padForCursor(document: string, at: number, block: string): string {
  const before = document.slice(0, at);
  const after = document.slice(at);
  const lead =
    before === "" || before.endsWith("\n\n")
      ? ""
      : before.endsWith("\n")
        ? "\n"
        : "\n\n";
  const trail =
    after === "" || after.startsWith("\n\n")
      ? "\n"
      : after.startsWith("\n")
        ? "\n"
        : "\n\n";
  return `${lead}${block.trim()}${trail}`;
}

interface PromptBarProps {
  documentText: string;
  editor: EditorActions;
  hasSelection: boolean;
  /** Bumped to open the bar and put the cursor in it. */
  focusRequest: number;
}

export function PromptBar({ documentText, editor, hasSelection, focusRequest }: PromptBarProps) {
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
    const replacesSelection = from !== to;
    const insert = replacesSelection
      ? result.data.insert
      : padForCursor(documentText, from, result.data.insert);
    setProposal({
      replacesSelection,
      change: {
        from,
        to,
        original: documentText.slice(from, to),
        insert,
        label: "AI writing",
      },
    });
  }

  function accept() {
    if (!proposal) return;
    const status = editor.applyChanges([proposal.change]);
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
      className="pointer-events-none sticky bottom-[max(1rem,env(safe-area-inset-bottom))] z-20 flex items-end justify-end gap-2 px-3 md:px-4"
    >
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
                : "Adds at the cursor"}
            </h2>
            <p className="max-h-[40dvh] overflow-y-auto rounded-md bg-success/5 p-2.5 font-mono text-sm leading-relaxed break-words whitespace-pre-wrap">
              {proposal.change.insert.trim()}
            </p>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-muted-foreground">
                Undo reverts it after you insert.
              </p>
              <div className="flex gap-2">
                <Button data-size="sm" onClick={() => setProposal(null)}>
                  Discard
                </Button>
                <Button data-size="sm" data-variant="solid" onClick={accept}>
                  Insert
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
          className="flex items-end gap-1.5"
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
            className="max-h-40 min-h-8 flex-1 resize-none border-0 bg-transparent px-1.5 py-1 shadow-none focus-visible:outline-none"
          />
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
              className={busy === "write" ? "size-4 animate-pulse" : "size-4"}
            />
          </IconButton>
        </form>
        <p
          role={error ? "alert" : "status"}
          className={
            error
              ? "mt-1.5 text-xs text-destructive"
              : busy
                ? "mt-1.5 text-xs text-muted-foreground"
                : "sr-only"
          }
        >
          {error ??
            (busy === "enhance"
              ? "Enhancing your prompt…"
              : busy === "write"
                ? "Writing…"
                : proposal
                  ? "Suggestion ready to insert."
                  : "")}
        </p>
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
    </Collapsible>
  );
}
