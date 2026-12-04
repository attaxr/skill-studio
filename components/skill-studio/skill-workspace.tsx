'use client';

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { EditorView } from '@codemirror/view';
import { useSWRConfig } from 'swr';
import { SKILLS_KEY, deleteSkill, errorMessage, saveSkillContent, skillKey, useSkillDocument } from '@/lib/hooks/use-skills';
import { analyzeSkill } from '@/lib/analysis';
import { applyTextChanges } from '@/lib/editing/changes';
import { planAddSection, planDeleteSection, planMoveSection } from '@/lib/editing/sections';
import type { SkillDocument } from '@/lib/skills/model';
import { AnalysisPanel } from './analysis-panel';
import { SkillEditor } from './skill-editor';
import type { EditorActions, SectionActions } from './types';
import { buttonDanger, buttonPrimary } from './ui-classes';

interface SkillWorkspaceProps {
  skillId: string;
  onDeleted: () => void;
}

export function SkillWorkspace({ skillId, onDeleted }: SkillWorkspaceProps) {
  const { data: skill, error } = useSkillDocument(skillId);

  if (error) {
    return (
      <p role="alert" className="p-6 text-sm text-destructive">
        {errorMessage(error)}
      </p>
    );
  }
  if (!skill) {
    return (
      <p role="status" className="p-6 text-sm text-muted-foreground">
        Loading skill…
      </p>
    );
  }
  return <LoadedWorkspace skill={skill} onDeleted={onDeleted} />;
}

function LoadedWorkspace({ skill, onDeleted }: { skill: SkillDocument; onDeleted: () => void }) {
  const { mutate } = useSWRConfig();
  const [initialValue] = useState(skill.content);
  const [draft, setDraft] = useState(skill.content);
  const [isSaving, setIsSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const viewRef = useRef<EditorView | null>(null);

  const report = useMemo(() => analyzeSkill(draft, skill.id), [draft, skill.id]);
  const isDirty = draft !== skill.content;

  useEffect(() => {
    if (!isDirty) return;
    const warnBeforeLeaving = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warnBeforeLeaving);
    return () => window.removeEventListener('beforeunload', warnBeforeLeaving);
  }, [isDirty]);

  async function save() {
    const snapshot = draft;
    setIsSaving(true);
    setNotice(null);
    try {
      const summary = await saveSkillContent(skill.id, snapshot);
      await mutate(skillKey(skill.id), { ...skill, ...summary, content: snapshot }, { revalidate: false });
      await mutate(SKILLS_KEY);
    } catch (error) {
      setNotice(errorMessage(error));
    } finally {
      setIsSaving(false);
    }
  }

  async function remove() {
    if (!window.confirm(`Delete “${skill.name}”? Its folder and SKILL.md will be removed from the library.`)) return;
    try {
      await deleteSkill(skill.id);
      await mutate(SKILLS_KEY);
      onDeleted();
    } catch (error) {
      setNotice(errorMessage(error));
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      void save();
    }
  }

  const editorActions: EditorActions = {
    focusRange(from, to = from) {
      const view = viewRef.current;
      if (!view) return;
      view.dispatch({ selection: { anchor: from, head: to }, scrollIntoView: true });
      view.focus();
    },
    applyChanges(changes) {
      const view = viewRef.current;
      if (!view || changes.length === 0) return;
      const result = applyTextChanges(view, changes);
      setNotice(result.status === 'stale' ? 'The document changed before this edit could run. Try again.' : null);
    },
  };

  const sectionActions: SectionActions = {
    move(headingFrom, direction) {
      const change = planMoveSection(draft, report.outline, headingFrom, direction);
      if (change) editorActions.applyChanges([change]);
    },
    remove(headingFrom) {
      const change = planDeleteSection(draft, report.outline, headingFrom);
      if (change) editorActions.applyChanges([change]);
    },
    add(title) {
      editorActions.applyChanges([planAddSection(draft, title)]);
    },
  };

  const statusLabel = isSaving ? 'Saving…' : isDirty ? 'Unsaved changes' : 'All changes saved';

  return (
    <section aria-labelledby="workspace-title" onKeyDown={handleKeyDown} className="flex min-h-dvh min-w-0 flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 md:px-6">
        <div className="min-w-0">
          <p className="truncate font-mono text-xs text-muted-foreground">{skill.path}</p>
          <h1 id="workspace-title" className="truncate text-lg font-semibold">
            {skill.name}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <p role="status" className="text-sm text-muted-foreground">
            {statusLabel}
          </p>
          <button type="button" onClick={remove} className={buttonDanger}>
            Delete
          </button>
          <button type="button" onClick={save} disabled={!isDirty || isSaving} className={buttonPrimary}>
            Save
          </button>
        </div>
      </header>

      {notice && (
        <p role="alert" className="border-b border-border bg-destructive/10 px-4 py-2 text-sm text-destructive md:px-6">
          {notice}
        </p>
      )}

      <div className="grid min-h-0 flex-1 xl:grid-cols-[minmax(0,1fr)_25rem]">
        <div className="flex min-w-0 flex-col p-4 md:p-6">
          <SkillEditor
            initialValue={initialValue}
            label={`Editing ${skill.name}`}
            onChange={setDraft}
            viewRef={viewRef}
          />
        </div>
        <AnalysisPanel report={report} editor={editorActions} sectionActions={sectionActions} />
      </div>
    </section>
  );
}
