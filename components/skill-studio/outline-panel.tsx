'use client';

import { useState, type FormEvent } from 'react';
import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import type { OutlineItem, SectionKind, SectionProfile } from '@/lib/analysis/types';
import type { SectionActions } from './types';
import { buttonSecondary, fieldInput, iconButton } from './ui-classes';

const KIND_LABELS: Record<SectionKind, string | null> = {
  general: 'Generic',
  specialised: 'Specific',
  mixed: 'Mixed',
  neutral: null,
};

function hasSibling(outline: OutlineItem[], index: number, direction: 'up' | 'down'): boolean {
  const step = direction === 'up' ? -1 : 1;
  const level = outline[index].level;
  for (let cursor = index + step; cursor >= 0 && cursor < outline.length; cursor += step) {
    if (outline[cursor].level < level) return false;
    if (outline[cursor].level === level) return true;
  }
  return false;
}

interface OutlinePanelProps {
  outline: OutlineItem[];
  sections: SectionProfile[];
  actions: SectionActions;
}

export function OutlinePanel({ outline, sections, actions }: OutlinePanelProps) {
  const [newTitle, setNewTitle] = useState('');
  const profileByHeading = new Map(sections.map((section) => [section.from, section]));

  function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = newTitle.trim();
    if (!title) return;
    actions.add(title);
    setNewTitle('');
  }

  return (
    <section aria-labelledby="outline-heading" className="flex flex-col gap-3">
      <h2 id="outline-heading" className="text-sm font-semibold">
        Outline
      </h2>

      {outline.length === 0 ? (
        <p className="text-sm text-muted-foreground">Add a heading to organise the skill.</p>
      ) : (
        <ol className="flex flex-col gap-0.5">
          {outline.map((heading, index) => {
            const label = KIND_LABELS[profileByHeading.get(heading.from)?.kind ?? 'neutral'];
            return (
              <li
                key={heading.from}
                className="flex items-center gap-1 rounded-md py-1 pr-1 hover:bg-card"
                style={{ paddingLeft: `${(heading.level - 1) * 0.75 + 0.5}rem` }}
              >
                <span className="min-w-0 flex-1 truncate text-sm">{heading.title}</span>
                {label && (
                  <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                    {label}
                  </span>
                )}
                <button
                  type="button"
                  aria-label={`Move “${heading.title}” up`}
                  disabled={!hasSibling(outline, index, 'up')}
                  onClick={() => actions.move(heading.from, 'up')}
                  className={iconButton}
                >
                  <ArrowUp aria-hidden="true" className="size-4" />
                </button>
                <button
                  type="button"
                  aria-label={`Move “${heading.title}” down`}
                  disabled={!hasSibling(outline, index, 'down')}
                  onClick={() => actions.move(heading.from, 'down')}
                  className={iconButton}
                >
                  <ArrowDown aria-hidden="true" className="size-4" />
                </button>
                <button
                  type="button"
                  aria-label={`Delete section “${heading.title}”`}
                  title="Deletes this section and its subsections. Undo restores it."
                  onClick={() => actions.remove(heading.from)}
                  className={iconButton}
                >
                  <Trash2 aria-hidden="true" className="size-4" />
                </button>
              </li>
            );
          })}
        </ol>
      )}

      <form onSubmit={handleAdd} className="flex gap-2">
        <label htmlFor="new-section-title" className="sr-only">
          New section title
        </label>
        <input
          id="new-section-title"
          value={newTitle}
          onChange={(event) => setNewTitle(event.target.value)}
          placeholder="New section title"
          className={fieldInput}
        />
        <button type="submit" disabled={!newTitle.trim()} className={buttonSecondary}>
          Add
        </button>
      </form>
    </section>
  );
}
