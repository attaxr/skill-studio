'use client';

import { useState } from 'react';
import { errorMessage, useSkillLibrary } from '@/lib/hooks/use-skills';
import { LibrarySidebar } from './library-sidebar';
import { SkillWorkspace } from './skill-workspace';

export function SkillStudio() {
  const { data: library, error } = useSkillLibrary();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const activeId = selectedId ?? library?.skills[0]?.id ?? null;

  return (
    <div className="grid min-h-dvh grid-cols-[minmax(0,1fr)] lg:grid-cols-[17rem_minmax(0,1fr)]">
      <LibrarySidebar
        skills={library?.skills ?? []}
        activeId={activeId}
        root={library?.root}
        onSelect={setSelectedId}
      />
      <main className="flex min-w-0 flex-col">
        {error ? (
          <p role="alert" className="p-6 text-sm text-destructive">
            {errorMessage(error)}
          </p>
        ) : !library ? (
          <p role="status" className="p-6 text-sm text-muted-foreground">
            Loading the skill library…
          </p>
        ) : activeId ? (
          <SkillWorkspace key={activeId} skillId={activeId} onDeleted={() => setSelectedId(null)} />
        ) : (
          <div className="flex flex-1 flex-col items-start justify-center gap-2 p-6 md:p-10">
            <h1 className="text-xl font-semibold text-balance">No skills in the library yet</h1>
            <p className="max-w-prose text-sm leading-relaxed text-muted-foreground">
              Create a skill from the sidebar. Its SKILL.md opens here with a live quality report.
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
