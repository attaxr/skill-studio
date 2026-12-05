'use client';

import { useDeferredValue, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { redo, undo } from '@codemirror/commands';
import type { EditorView } from '@codemirror/view';
import { analyzeSkill, findingKey, type AiFinding, type Finding, type TextFix } from '@/lib/analysis';
import { applyTextChanges, type TextChange } from '@/lib/editing/changes';
import { planAddSection, planDeleteSection, planMoveSection } from '@/lib/editing/sections';
import { requestAiReview } from '@/lib/hooks/use-ai-editing';
import { errorMessage, useRecommendations, useSkillDocument, useSkillMutations } from '@/lib/hooks/use-skills';
import type { SkillDocument } from '@/lib/skills/model';
import { AnalysisPanel } from './analysis-panel';
import { EditorToolbar } from './editor-toolbar';
import { MarkdownPreview } from './markdown-preview';
import { SelectionAssistant } from './selection-assistant';
import { SkillEditor } from './skill-editor';
import type {
  AiReviewState,
  EditorActions,
  EditorMode,
  SectionActions,
  TextSelection,
} from './types';
import { buttonDanger, buttonPrimary } from './ui-classes';

const AUTOSAVE_DELAY_MS = 1200;
const STALE_EDIT_MESSAGE = 'The text changed before this edit could be applied. Select it again and retry.';
const EDITOR_REGION_ID = 'skill-editor-region';

type LocatedFinding = Finding & { from: number };
type AiRun = { status: 'idle' } | { status: 'running' } | { status: 'error'; message: string };

const isLocated = (finding: Finding): finding is LocatedFinding => finding.from !== undefined;

interface SkillWorkspaceProps {
  skillId: string;
  onDeleted: () => void;
}

export function SkillWorkspace({ skillId, onDeleted }: SkillWorkspaceProps) {
  const skill = useSkillDocument(skillId);
  if (skill === undefined) {
    return (
      <p role="status" className="p-6 text-sm text-muted-foreground">
        Loading skill…
      </p>
    );
  }
  if (skill === null) {
    return (
      <p role="alert" className="p-6 text-sm text-destructive">
        {`The skill ${skillId} no longer exists.`}
      </p>
    );
  }
  return <LoadedWorkspace key={skill.id} skill={skill} onDeleted={onDeleted} />;
}

function LoadedWorkspace({ skill, onDeleted }: { skill: SkillDocument; onDeleted: () => void }) {
  const { saveSkill, removeSkill, replaceAiFindings, dismissFinding, restoreDismissed, recordAnalysis } =
    useSkillMutations();
  const recommendations = useRecommendations(skill.id);

  const [initialValue] = useState(skill.content);
  const [draft, setDraft] = useState(skill.content);
  const [selection, setSelection] = useState<TextSelection | null>(null);
  const [mode, setMode] = useState<EditorMode>('edit');
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [aiRun, setAiRun] = useState<AiRun>({ status: 'idle' });
  const [issueIndex, setIssueIndex] = useState(0);
  const viewRef = useRef<EditorView | null>(null);
  const savedContentRef = useRef(skill.content);
  const saveRef = useRef<() => Promise<void>>(async () => {});
  const deferredDraft = useDeferredValue(draft);

  const aiFindings = useMemo<readonly AiFinding[]>(
    () =>
      (recommendations ?? [])
        .filter((item) => item.source === 'ai' && item.status === 'open')
        .map((item) => item.finding as AiFinding),
    [recommendations],
  );
  const dismissedKeys = useMemo(
    () => new Set((recommendations ?? []).filter((item) => item.status === 'dismissed').map((item) => item.key)),
    [recommendations],
  );
  const report = useMemo(() => analyzeSkill(draft, skill.id, aiFindings), [draft, skill.id, aiFindings]);
  const findings = useMemo(
    () => report.findings.filter((finding) => !dismissedKeys.has(findingKey(finding))),
    [report, dismissedKeys],
  );
  const issues = useMemo(() => findings.filter(isLocated), [findings]);
  const issuePosition = issues.length === 0 ? 0 : Math.min(issueIndex, issues.length - 1) + 1;
  const isDirty = draft !== skill.content;
  const alertMessage = saveError ?? notice;

  const aiState: AiReviewState =
    aiRun.status === 'running'
      ? { status: 'running' }
      : aiRun.status === 'error'
        ? { status: 'error', message: aiRun.message }
        : skill.aiReviewedAt === null
          ? { status: 'idle' }
          : { status: 'done', count: aiFindings.length };
  const isStale = skill.aiReviewedAt !== null && Date.parse(skill.updatedAt) > skill.aiReviewedAt;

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
      await recordAnalysis(skill.id, saved.versionId, analyzeSkill(snapshot, skill.id, aiFindings));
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
    if (!isDirty || isSaving || saveError) return;
    const timer = window.setTimeout(() => void saveRef.current(), AUTOSAVE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [draft, isDirty, isSaving, saveError]);

  function handleDraftChange(value: string) {
    setDraft(value);
    if (saveError) setSaveError(null);
  }

  async function remove() {
    if (!window.confirm(`Delete “${skill.name}”? This cannot be undone.`)) return;
    try {
      await removeSkill(skill.id);
      onDeleted();
    } catch (caught) {
      setNotice(errorMessage(caught));
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      if (isDirty && !isSaving) void save();
    }
  }

  function applyChanges(changes: TextChange[]) {
    const view = viewRef.current;
    if (!view || changes.length === 0) return 'empty' as const;
    return applyTextChanges(view, changes).status;
  }

  function applyWithNotice(changes: TextChange[]) {
    if (applyChanges(changes) === 'stale') setNotice(STALE_EDIT_MESSAGE);
  }

  const editorActions: EditorActions = { applyChanges };

  function revealRange(from: number, to: number) {
    setMode('edit');
    window.requestAnimationFrame(() => {
      const view = viewRef.current;
      if (!view) return;
      view.dispatch({ selection: { anchor: from, head: to }, scrollIntoView: true });
      if (!window.matchMedia('(pointer: coarse)').matches) view.focus();
      if (window.matchMedia('(max-width: 1279px)').matches) {
        document.getElementById(EDITOR_REGION_ID)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
      }
    });
  }

  function showFinding(finding: Finding) {
    if (!isLocated(finding)) return;
    const index = issues.findIndex((issue) => issue.id === finding.id);
    if (index >= 0) setIssueIndex(index);
    revealRange(finding.from, finding.to ?? finding.from);
  }

  function stepIssue(step: 1 | -1) {
    if (issues.length === 0) return;
    const next = (issuePosition - 1 + step + issues.length) % issues.length;
    setIssueIndex(next);
    const issue = issues[next];
    revealRange(issue.from, issue.to ?? issue.from);
  }

  function runHistory(command: typeof undo) {
    const view = viewRef.current;
    if (view) command(view);
  }

  async function runAiReview() {
    setAiRun({ status: 'running' });
    try {
      const { findings: reviewed } = await requestAiReview(draft);
      await replaceAiFindings(skill.id, reviewed);
      setAiRun({ status: 'idle' });
    } catch (caught) {
      setAiRun({ status: 'error', message: errorMessage(caught) });
    }
  }

  async function dismiss(finding: Finding) {
    try {
      await dismissFinding(skill.id, finding);
    } catch (caught) {
      setNotice(errorMessage(caught));
    }
  }

  async function restoreAll() {
    try {
      await restoreDismissed(skill.id);
    } catch (caught) {
      setNotice(errorMessage(caught));
    }
  }

  const sectionActions: SectionActions = {
    move(headingFrom, direction) {
      const change = planMoveSection(draft, report.outline, headingFrom, direction);
      if (change) applyWithNotice([change]);
    },
    remove(headingFrom) {
      const change = planDeleteSection(draft, report.outline, headingFrom);
      if (change) applyWithNotice([change]);
    },
    add(title) {
      applyWithNotice([planAddSection(draft, title)]);
    },
  };

  return (
    <section aria-labelledby="workspace-title" onKeyDown={handleKeyDown} className="flex min-h-dvh min-w-0 flex-col">
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-b border-border px-4 py-3 md:px-6">
        <div className="min-w-0">
          <p className="truncate font-mono text-xs text-muted-foreground">{skill.slug}/SKILL.md</p>
          <h1 id="workspace-title" className="truncate text-lg font-semibold tracking-tight">
            {skill.name}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <span role="status" className="text-xs text-muted-foreground">
            {isSaving
              ? 'Saving…'
              : saveError
                ? 'Not saved'
                : isDirty
                  ? 'Unsaved changes'
                  : 'All changes saved'}
          </span>
          <button type="button" onClick={remove} className={buttonDanger}>
            Delete
          </button>
          <button type="button" onClick={save} disabled={!isDirty || isSaving} className={buttonPrimary}>
            Save
          </button>
        </div>
      </header>

      {alertMessage && (
        <p role="alert" className="border-b border-border bg-muted px-4 py-2 text-sm md:px-6">
          {alertMessage}
        </p>
      )}

      <div className="grid min-h-0 flex-1 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="flex min-w-0 flex-col">
          <EditorToolbar
            mode={mode}
            onModeChange={setMode}
            onUndo={() => runHistory(undo)}
            onRedo={() => runHistory(redo)}
            issueCount={issues.length}
            issuePosition={issuePosition}
            onPreviousIssue={() => stepIssue(-1)}
            onNextIssue={() => stepIssue(1)}
          />
          <div id={EDITOR_REGION_ID} className="relative flex min-h-[60dvh] flex-1 flex-col">
            <SkillEditor
              initialValue={initialValue}
              label={`Editing ${skill.name}`}
              isVisible={mode === 'edit'}
              onChange={handleDraftChange}
              onSelectionChange={setSelection}
              viewRef={viewRef}
            />
            {mode === 'preview' && <MarkdownPreview content={deferredDraft} />}
          </div>
          <SelectionAssistant
            selection={selection}
            documentText={draft}
            isActive={mode === 'edit'}
            editor={editorActions}
          />
        </div>

        <AnalysisPanel
          report={report}
          findings={findings}
          dismissedCount={dismissedKeys.size}
          sectionActions={sectionActions}
          ai={{ state: aiState, isStale, onRun: runAiReview }}
          onApplyFixes={(fixes: TextFix[]) => applyWithNotice(fixes)}
          onShow={showFinding}
          onDismiss={dismiss}
          onRestore={restoreAll}
        />
      </div>
    </section>
  );
}
