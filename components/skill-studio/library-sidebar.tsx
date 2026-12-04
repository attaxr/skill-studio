'use client';

import { useState, type FormEvent } from 'react';
import { useSWRConfig } from 'swr';
import { SKILLS_KEY, createSkill, errorMessage } from '@/lib/hooks/use-skills';
import type { SkillSummary } from '@/lib/skills/model';
import { cn } from '@/lib/utils';
import { buttonPrimary, fieldInput } from './ui-classes';

interface LibrarySidebarProps {
  skills: SkillSummary[];
  activeId: string | null;
  root: string | undefined;
  onSelect: (id: string) => void;
}

export function LibrarySidebar({ skills, activeId, root, onSelect }: LibrarySidebarProps) {
  const { mutate } = useSWRConfig();
  const [name, setName] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;

    setIsCreating(true);
    setCreateError(null);
    try {
      const created = await createSkill(trimmed);
      await mutate(SKILLS_KEY);
      setName('');
      onSelect(created.id);
    } catch (error) {
      setCreateError(errorMessage(error));
    } finally {
      setIsCreating(false);
    }
  }

  return (
    <aside className="flex flex-col gap-6 border-b border-border bg-card p-4 lg:sticky lg:top-0 lg:h-dvh lg:border-b-0 lg:border-r">
      <div className="flex flex-col gap-1">
        <p className="font-mono text-xs tracking-widest text-muted-foreground uppercase">Skill Studio</p>
        <p className="text-sm text-muted-foreground">Write and check SKILL.md files for agents.</p>
      </div>

      <form onSubmit={handleCreate} className="flex flex-col gap-2">
        <label htmlFor="new-skill-name" className="text-sm font-medium">
          New skill
        </label>
        <div className="flex gap-2">
          <input
            id="new-skill-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="e.g. Incident summaries"
            maxLength={100}
            className={fieldInput}
          />
          <button type="submit" disabled={isCreating || !name.trim()} className={buttonPrimary}>
            Create
          </button>
        </div>
        {createError && (
          <p role="alert" className="text-xs text-destructive">
            {createError}
          </p>
        )}
      </form>

      <nav aria-label="Skills" className="min-h-0 flex-1 overflow-y-auto">
        {skills.length === 0 ? (
          <p className="text-sm text-muted-foreground">No skills yet.</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {skills.map((skill) => {
              const isActive = skill.id === activeId;
              return (
                <li key={skill.id}>
                  <button
                    type="button"
                    aria-current={isActive ? 'true' : undefined}
                    onClick={() => onSelect(skill.id)}
                    className={cn(
                      'flex w-full flex-col gap-0.5 rounded-md px-3 py-2 text-left transition-colors hover:bg-muted',
                      isActive && 'bg-muted ring-1 ring-primary/40',
                    )}
                  >
                    <span className="truncate text-sm font-medium">{skill.name}</span>
                    <span className="truncate font-mono text-xs text-muted-foreground">{skill.id}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </nav>

      {root && <p className="font-mono text-[11px] break-all text-muted-foreground">Library: {root}</p>}
    </aside>
  );
}
