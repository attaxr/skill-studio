'use client';

import { useState, type FormEvent } from 'react';
import { errorMessage, useSkillMutations } from '@/lib/hooks/use-skills';
import type { SkillSummary } from '@/lib/skills/model';
import { cn } from '@/lib/utils';
import { buttonPrimary, fieldInput } from './ui-classes';

const SKELETON_ROWS = 2;

interface LibrarySidebarProps {
  skills: SkillSummary[] | undefined;
  activeId: string | null;
  onSelect: (id: string) => void;
}

export function LibrarySidebar({ skills, activeId, onSelect }: LibrarySidebarProps) {
  const { createSkill } = useSkillMutations();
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
      const id = await createSkill(trimmed);
      setName('');
      onSelect(id);
    } catch (error) {
      setCreateError(errorMessage(error));
    } finally {
      setIsCreating(false);
    }
  }

  return (
    <aside className="flex flex-col gap-4 border-b border-border bg-card px-4 py-4 lg:sticky lg:top-0 lg:h-dvh lg:gap-6 lg:border-r lg:border-b-0 lg:py-6">
      <div className="flex flex-col gap-1">
        <p className="font-mono text-xs tracking-widest text-muted-foreground uppercase">Skill Studio</p>
        <p className="hidden text-sm text-muted-foreground lg:block">Write and check SKILL.md files for agents.</p>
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
            className={cn(fieldInput, 'min-w-0 flex-1')}
          />
          <button type="submit" disabled={isCreating || !name.trim()} className={buttonPrimary}>
            {isCreating ? 'Creating…' : 'Create'}
          </button>
        </div>
        {createError && (
          <p role="alert" className="text-xs text-destructive">
            {createError}
          </p>
        )}
      </form>

      <nav aria-label="Skills" className="min-h-0 lg:flex-1 lg:overflow-y-auto">
        {skills === undefined ? (
          <ul aria-label="Loading skills" className="flex flex-col gap-2">
            {Array.from({ length: SKELETON_ROWS }, (_, index) => (
              <li key={index} className="h-11 animate-pulse rounded-md bg-muted" />
            ))}
          </ul>
        ) : skills.length === 0 ? (
          <p className="text-sm text-muted-foreground">No skills yet.</p>
        ) : (
          <ul className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 lg:mx-0 lg:flex-col lg:overflow-visible lg:p-0">
            {skills.map((skill) => {
              const isActive = skill.id === activeId;
              return (
                <li key={skill.id} className="shrink-0 lg:shrink">
                  <button
                    type="button"
                    aria-current={isActive ? 'true' : undefined}
                    onClick={() => onSelect(skill.id)}
                    className={cn(
                      'flex min-h-11 w-44 flex-col justify-center gap-0.5 rounded-md px-3 py-2 text-left transition-colors hover:bg-muted lg:w-full',
                      isActive && 'bg-muted ring-1 ring-primary/40',
                    )}
                  >
                    <span className="truncate text-sm font-medium">{skill.name}</span>
                    <span className="truncate font-mono text-xs text-muted-foreground">{skill.slug}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </nav>
    </aside>
  );
}
