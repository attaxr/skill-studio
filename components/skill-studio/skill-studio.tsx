'use client';

import { useState } from 'react';
import { useSkillLibrary } from '@/lib/hooks/use-skills';
import { EmptyLibrary } from './empty-library';
import { LibrarySidebar } from './library-sidebar';
import { SkillWorkspace } from './skill-workspace';

export function SkillStudio() {
  const skills = useSkillLibrary();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const activeId = skills?.some((skill) => skill.id === selectedId) ? selectedId : (skills?.[0]?.id ?? null);

  return (
    <div className="grid min-h-dvh grid-cols-[minmax(0,1fr)] lg:grid-cols-[17rem_minmax(0,1fr)]">
      <LibrarySidebar skills={skills} activeId={activeId} onSelect={setSelectedId} />
      <main className="flex min-w-0 flex-col">
        {activeId ? (
          <SkillWorkspace key={activeId} skillId={activeId} onDeleted={() => setSelectedId(null)} />
        ) : (
          <EmptyLibrary isLoading={skills === undefined} />
        )}
      </main>
    </div>
  );
}
