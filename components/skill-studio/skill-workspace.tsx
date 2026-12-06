'use client';

import { useDeferredValue, useEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react';
import { redo, undo } from '@codemirror/commands';
import type { EditorView } from '@codemirror/view';
import { Download, MoreHorizontal, Trash2 } from 'lucide-react';
import { Button } from '@ui-sdk/react/button';
import { confirm } from '@ui-sdk/react/alert-dialog';
import { Resizable, ResizableHandle, ResizablePanel } from '@ui-sdk/react/resizable';
import { Menu, MenuContent, MenuItem, MenuItemIcon, MenuSeparator, MenuTrigger } from '@ui-sdk/react/menu';
import { toast } from '@ui-sdk/react/toast';
import { useAction } from 'convex/react';
import { api } from '@/convex/_generated/api';
import { reviewSkill } from '@/app/actions';
import { analyzeSkill, findingKey, type AiFinding, type Finding, type TextFix } from '@/lib/analysis';
import { applyTextChanges, type TextChange } from '@/lib/editing/changes';
import { passageAround } from '@/lib/editing/passage';
import { planAddSection, planDeleteSection, planMoveSection } from '@/lib/editing/sections';
import { errorMessage, useRecommendations, useSkillDocument, useSkillFiles, useSkillMutations } from '@/lib/hooks/use-skills';
import type { SplitProposal } from '@/lib/skills/split';
import { SKILL_FILE_NAME, type SkillDocument } from '@/lib/skills/model';
import type { SkillData } from '@/lib/hooks/use-skills';
import { downloadBlob } from '@/lib/skills/export';
import { AnalysisPanel } from './analysis-panel';
import { EditorToolbar } from './editor-toolbar';
import { MarkdownPreview } from './markdown-preview';
import { PromptBar } from './prompt-bar';
import { SelectionAssistant } from './selection-assistant';
import { SkillEditor } from './skill-editor';
import { SplitDialog } from './split-dialog';
import type {
  AiReviewState,
  EditorActions,
  EditorHighlight,
  EditorMode,
  SectionActions,
  TextSelection,
} from './types';

const AUTOSAVE_DELAY_MS = 1200;
const STALE_EDIT_MESSAGE = 'The text changed before this edit could be applied. Select it again and retry.';
const EDITOR_REGION_ID = 'skill-editor-region';
const WIDE_QUERY = '(min-width: 1280px)';

function subscribeWide(onChange: () => void) {
  const query = window.matchMedia(WIDE_QUERY);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

const useIsWide = () => useSyncExternalStore(subscribeWide, () => window.matchMedia(WIDE_QUERY).matches, () => true);

type LocatedFinding = Finding & { from: number };
type AiRun = { status: 'idle' } | { status: 'running' } | { status: 'error'; message: string };

const isLocated = (finding: Finding): finding is LocatedFinding => finding.from !== undefined;

interface SkillWorkspaceProps {
  skillId: string;
  /** The server-rendered copy, so the editor paints before the live subscription connects. */
  initialSkill?: SkillData;
  onDeleted: () => void;
}

export function SkillWorkspace({ skillId, initialSkill, onDeleted }: SkillWorkspaceProps) {
  const skill = useSkillDocument(skillId, initialSkill);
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
  const { saveSkill, removeSkill, dismissFinding, restoreDismissed, recordAnalysis } = useSkillMutations();
  const recommendations = useRecommendations(skill.id);
  const bundled = useSkillFiles(skill.id);
  const splitSkill = useAction(api.ai.splitSkill);
  const [isSplitting, setIsSplitting] = useState(false);
  const [splitProposal, setSplitProposal] = useState<(SplitProposal & { provider: string }) | null>(null);
  const suggestFix = useAction(api.ai.suggestFix);
  const [suggestions, setSuggestions] = useState<ReadonlyMap<string, TextFix>>(new Map());
  const [suggesting, setSuggesting] = useState<ReadonlySet<string>>(new Set());

  const [initialValue, setInitialValue] = useState(skill.content);
  const [draft, setDraft] = useState(skill.content);
  const [selection, setSelection] = useState<TextSelection | null>(null);
  const [mode, setMode] = useState<EditorMode>('edit');
  const isWide = useIsWide();
  const [promptFocus, setPromptFocus] = useState(0);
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
  // The folder name is the slug, never the database id, so the name rules compare like with like.
  const report = useMemo(() => analyzeSkill(draft, skill.slug, aiFindings), [draft, skill.slug, aiFindings]);
  const findings = useMemo(
    () =>
      report.findings
        .filter((finding) => !dismissedKeys.has(findingKey(finding)))
        .map((finding) => {
          const fix = finding.fix ? undefined : suggestions.get(findingKey(finding));
          // A suggestion only applies while the passage it rewrites is unchanged.
          return fix && draft.slice(fix.from, fix.to) === fix.original ? { ...finding, fix } : finding;
        }),
    [report, dismissedKeys, suggestions, draft],
  );
  const issues = useMemo(() => findings.filter(isLocated), [findings]);
  const highlights = useMemo<EditorHighlight[]>(
    () =>
      issues.map((issue) => ({
        from: issue.from,
        to: issue.to ?? issue.from,
        severity: issue.severity,
        finding: issue,
      })),
    [issues],
  );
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

  function handleDraftChange(value: string) {
    setDraft(value);
    if (saveError) setSaveError(null);
  }

  async function remove() {
    const agreed = await confirm({
      title: `Delete “${skill.name}”?`,
      description: 'The skill and its version history are removed. This cannot be undone.',
      confirmLabel: 'Delete skill',
    });
    if (!agreed) return;
    try {
      await removeSkill(skill.id);
      toast(`Deleted “${skill.name}”`);
      onDeleted();
    } catch (caught) {
      setNotice(errorMessage(caught));
    }
  }

  function downloadFile() {
    downloadBlob(new Blob([draft], { type: 'text/markdown' }), `${skill.slug}-${SKILL_FILE_NAME}`);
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

  function insertionRange() {
    const view = viewRef.current;
    if (!view) return { from: draft.length, to: draft.length };
    const { from, to } = view.state.selection.main;
    const closing = draft.startsWith('---') ? draft.indexOf('\n---', 3) : -1;
    const frontmatterEnd = closing < 0 ? 0 : closing + 4;
    return from < frontmatterEnd ? { from: draft.length, to: draft.length } : { from, to };
  }

  const editorActions: EditorActions = { applyChanges, insertionRange };

  function revealRange(from: number, to: number) {
    setMode('edit');
    window.requestAnimationFrame(() => {
      const view = viewRef.current;
      if (!view) return;
      // Findings come from the deferred draft, so right after an edit their positions can run past the end.
      const end = view.state.doc.length;
      view.dispatch({ selection: { anchor: Math.min(from, end), head: Math.min(to, end) }, scrollIntoView: true });
      if (!window.matchMedia('(pointer: coarse)').matches) view.focus();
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
    const result = await reviewSkill(skill.id, draft);
    if (!result.ok) {
      setAiRun({ status: 'error', message: result.error });
      return;
    }
    setAiRun({ status: 'idle' });
    const { count, provider } = result.data;
    toast(count === 0 ? `${provider} found nothing to change.` : `${provider} found ${count} ${count === 1 ? 'issue' : 'issues'}.`);
  }

  function rewriteWithPrompt(finding: Finding) {
    const view = viewRef.current;
    if (!view || finding.from === undefined) return;
    const { from, to } = passageAround(draft, finding.from, finding.to ?? finding.from);
    view.dispatch({ selection: { anchor: from, head: to } });
    setPromptFocus((count) => count + 1);
  }

  async function runSuggest(finding: Finding) {
    if (finding.from === undefined) return;
    const key = findingKey(finding);
    const { from, to } = passageAround(draft, finding.from, finding.to ?? finding.from);
    setSuggesting((current) => new Set(current).add(key));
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
      setSuggesting((current) => {
        const next = new Set(current);
        next.delete(key);
        return next;
      });
    }
  }

  async function runSplit() {
    setIsSplitting(true);
    try {
      setSplitProposal(await splitSkill({ content: draft, existingPaths: bundled.files?.map((file) => file.path) ?? [] }));
    } catch (caught) {
      toast.error(errorMessage(caught));
    } finally {
      setIsSplitting(false);
    }
  }

  async function applySplit(proposal: SplitProposal) {
    try {
      await bundled.saveFiles(proposal.files);
    } catch (caught) {
      toast.error(errorMessage(caught));
      return;
    }
    applyWithNotice([{ from: 0, to: draft.length, original: draft, insert: proposal.skill, label: 'Split into reference files' }]);
    setSplitProposal(null);
    toast.success(`Moved detail into ${proposal.files.length} ${proposal.files.length === 1 ? 'file' : 'files'}.`);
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
    <section aria-labelledby="workspace-title" onKeyDown={handleKeyDown} className="flex h-[calc(100dvh-3rem)] min-w-0 flex-col">
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border px-4 py-3 md:px-6">
        <div className="min-w-0">
          <p className="truncate font-mono text-xs text-muted-foreground">{skill.slug}/SKILL.md</p>
          <h1 id="workspace-title" className="truncate text-lg font-semibold tracking-tight">
            {skill.name}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <span role="status" className="text-xs text-muted-foreground tabular-nums">
            {isSaving
              ? 'Saving…'
              : saveError
                ? 'Not saved'
                : isDirty
                  ? 'Unsaved changes'
                  : 'All changes saved'}
          </span>
          <Button data-variant="solid" onClick={save} disabled={!isDirty || isSaving}>
            Save
          </Button>
          <Menu>
            <MenuTrigger data-variant="ghost" aria-label="More actions" className="size-8 px-0">
              <MoreHorizontal aria-hidden="true" className="size-4" />
            </MenuTrigger>
            <MenuContent align="end">
              <MenuItem onSelect={downloadFile}>
                <MenuItemIcon>
                  <Download aria-hidden="true" className="size-4" />
                </MenuItemIcon>
                Download {SKILL_FILE_NAME}
              </MenuItem>
              <MenuSeparator />
              <MenuItem destructive onSelect={() => void remove()}>
                <MenuItemIcon>
                  <Trash2 aria-hidden="true" className="size-4" />
                </MenuItemIcon>
                Delete skill
              </MenuItem>
            </MenuContent>
          </Menu>
        </div>
      </header>

      {alertMessage && (
        <p role="alert" className="border-b border-border bg-muted px-4 py-2 text-sm md:px-6">
          {alertMessage}
        </p>
      )}

      <Resizable
        key={isWide ? 'row' : 'column'}
        orientation={isWide ? 'horizontal' : 'vertical'}
        autoSaveId={isWide ? 'skill-workspace' : 'skill-workspace-stacked'}
        className="min-h-0 flex-1"
      >
        <ResizablePanel id="editor" minSize={isWide ? '28rem' : '12rem'} className="flex min-h-0 min-w-0 flex-col overflow-y-auto p-0">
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
          <div id={EDITOR_REGION_ID} className="relative flex flex-[1_0_auto] flex-col">
            <SkillEditor
              initialValue={initialValue}
              label={`Editing ${skill.name}`}
              isVisible={mode === 'edit'}
              highlights={highlights}
              findingActions={{ onApply: (finding) => finding.fix && applyWithNotice([finding.fix]), onSuggest: (finding) => void runSuggest(finding), onRewrite: rewriteWithPrompt }}
              onChange={handleDraftChange}
              onSelectionChange={setSelection}
              viewRef={viewRef}
            />
            {mode === 'preview' && <MarkdownPreview content={deferredDraft} />}
            {mode === 'edit' && (
              <PromptBar documentText={draft} editor={editorActions} hasSelection={selection !== null} focusRequest={promptFocus} />
            )}
          </div>
          <SelectionAssistant
            selection={selection}
            documentText={draft}
            isActive={mode === 'edit'}
            editor={editorActions}
          />
        </ResizablePanel>

        <ResizableHandle
          aria-label="Resize analysis panel"
          className="relative shrink-0 bg-border outline-none after:absolute after:content-[''] hover:bg-primary focus-visible:bg-primary data-dragging:bg-primary data-[orientation=horizontal]:w-px data-[orientation=horizontal]:after:inset-y-0 data-[orientation=horizontal]:after:-left-1 data-[orientation=horizontal]:after:w-2 data-[orientation=vertical]:h-px data-[orientation=vertical]:after:inset-x-0 data-[orientation=vertical]:after:-top-1 data-[orientation=vertical]:after:h-2"
        />

        <ResizablePanel
          id="analysis"
          defaultSize={isWide ? '24rem' : '40%'}
          minSize={isWide ? '22rem' : '10rem'}
          maxSize={isWide ? '40rem' : '75%'}
          className="min-h-0 min-w-0 p-0"
        >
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
            split={{ running: isSplitting, onRun: () => void runSplit() }}
            suggest={{ pending: suggesting, onRun: (finding) => void runSuggest(finding) }}
            files={bundled}
          />
        </ResizablePanel>
      </Resizable>
      <SplitDialog
        proposal={splitProposal}
        currentLines={draft.split('\n').length}
        onApply={applySplit}
        onCancel={() => setSplitProposal(null)}
      />
    </section>
  );
}
