'use client';

import { useEffect, useRef, useState } from 'react';
import { useAction } from 'convex/react';
import { toast } from '@ui-sdk/react/toast';
import { api } from '@/convex/_generated/api';
import { analyzeSkill, findingKey, type AiFinding, type Finding, type TextFix } from '@/lib/analysis';
import type { TextChange } from '@/lib/editing/changes';
import { passageAround } from '@/lib/editing/passage';
import { errorMessage, useSkillFiles, useSkillMutations } from '@/lib/hooks/use-skills';
import type { SkillDocument } from '@/lib/skills/model';
import type { SplitProposal } from '@/lib/skills/split';

const AUTOSAVE_DELAY_MS = 1200;

/** The editor's text, kept in step with the server and saved automatically after a pause in typing. */
export function useDraftAutosave(skill: SkillDocument, aiFindings: readonly AiFinding[]) {
  const { saveSkill, recordAnalysis } = useSkillMutations();
  const [initialValue, setInitialValue] = useState(skill.content);
  const [draft, setDraft] = useState(skill.content);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const savedContentRef = useRef(skill.content);
  const saveRef = useRef<() => Promise<void>>(async () => {});
  const isDirty = draft !== skill.content;

  // A newer copy arrived from the server (another tab, or a stale first paint) and nothing local is unsaved: show it.
  useEffect(() => {
    if (skill.content === savedContentRef.current || draft !== savedContentRef.current) return;
    savedContentRef.current = skill.content;
    setInitialValue(skill.content);
    setDraft(skill.content);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [skill.content]);

  useEffect(() => {
    if (!isDirty) return;
    const warnBeforeLeaving = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warnBeforeLeaving);
    return () => window.removeEventListener('beforeunload', warnBeforeLeaving);
  }, [isDirty]);

  async function save() {
    const snapshot = draft;
    if (snapshot === savedContentRef.current) return;

    setIsSaving(true);
    setSaveError(null);
    try {
      const saved = await saveSkill(skill.id, snapshot);
      savedContentRef.current = snapshot;
      await recordAnalysis(skill.id, saved.versionId, analyzeSkill(snapshot, skill.slug, aiFindings));
    } catch (caught) {
      setSaveError(errorMessage(caught));
    } finally {
      setIsSaving(false);
    }
  }

  useEffect(() => {
    saveRef.current = save;
  });

  useEffect(() => {
    if (draft === savedContentRef.current || isSaving || saveError) return;
    const timer = window.setTimeout(() => void saveRef.current(), AUTOSAVE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [draft, isDirty, isSaving, saveError]);

  function changeDraft(value: string) {
    setDraft(value);
    if (saveError) setSaveError(null);
  }

  return { initialValue, draft, isDirty, isSaving, saveError, save, changeDraft };
}

/** AI rewrites for findings the rules cannot fix, keyed by finding, plus which ones are still being written. */
export function useFixSuggestions(draft: string) {
  const suggestFix = useAction(api.ai.suggestFix);
  const [suggestions, setSuggestions] = useState<ReadonlyMap<string, TextFix>>(new Map());
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());

  async function run(finding: Finding) {
    if (finding.from === undefined) return;
    const key = findingKey(finding);
    const { from, to } = passageAround(draft, finding.from, finding.to ?? finding.from);
    setPending((current) => new Set(current).add(key));
    try {
      const { insert } = await suggestFix({
        document: draft,
        from,
        to,
        rule: finding.rule,
        title: finding.title,
        explanation: finding.explanation,
        suggestion: finding.suggestion,
      });
      const fix: TextFix = { from, to, original: draft.slice(from, to), insert, label: 'Apply suggestion' };
      setSuggestions((current) => new Map(current).set(key, fix));
    } catch (caught) {
      toast.error(errorMessage(caught));
    } finally {
      setPending((current) => {
        const next = new Set(current);
        next.delete(key);
        return next;
      });
    }
  }

  return { suggestions, pending, run };
}

/** Asks the AI to move detail into reference files, and applies the proposal once the user accepts it. */
export function useSplitSkill(
  draft: string,
  bundled: ReturnType<typeof useSkillFiles>,
  applyChanges: (changes: TextChange[]) => void,
) {
  const splitSkill = useAction(api.ai.splitSkill);
  const [isSplitting, setIsSplitting] = useState(false);
  const [proposal, setProposal] = useState<(SplitProposal & { provider: string }) | null>(null);

  async function run() {
    setIsSplitting(true);
    try {
      setProposal(await splitSkill({ content: draft, existingPaths: bundled.files?.map((file) => file.path) ?? [] }));
    } catch (caught) {
      toast.error(errorMessage(caught));
    } finally {
      setIsSplitting(false);
    }
  }

  async function apply(accepted: SplitProposal) {
    try {
      await bundled.saveFiles(accepted.files);
    } catch (caught) {
      toast.error(errorMessage(caught));
      return;
    }
    applyChanges([{ from: 0, to: draft.length, original: draft, insert: accepted.skill, label: 'Split into reference files' }]);
    setProposal(null);
    toast.success(`Moved detail into ${accepted.files.length} ${accepted.files.length === 1 ? 'file' : 'files'}.`);
  }

  return { isSplitting, proposal, run, apply, cancel: () => setProposal(null) };
}
