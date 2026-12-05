'use client';

import { useState, type FormEvent } from 'react';
import { useCategoryActions } from '@/lib/hooks/use-library';
import { errorMessage } from '@/lib/hooks/use-skills';
import { buttonDanger, buttonPrimary, buttonSecondary, fieldInput } from '@/components/skill-studio/ui-classes';

export interface CategoryItem {
  id: string;
  name: string;
  order: number;
}

interface CategoryRowProps {
  category: CategoryItem;
  isFirst: boolean;
  isLast: boolean;
  onRename: (id: string, name: string) => void;
  onMove: (id: string, direction: -1 | 1) => void;
  onDelete: (category: CategoryItem) => void;
}

function CategoryRow({ category, isFirst, isLast, onRename, onMove, onDelete }: CategoryRowProps) {
  const [draft, setDraft] = useState(category.name);
  const isChanged = draft.trim() !== '' && draft.trim() !== category.name;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isChanged) onRename(category.id, draft);
  }

  return (
    <li className="flex flex-wrap items-center gap-2 rounded-lg border border-border p-2">
      <form onSubmit={handleSubmit} className="flex min-w-0 flex-1 items-center gap-2">
        <label htmlFor={`category-${category.id}`} className="sr-only">
          Name for category {category.name}
        </label>
        <input
          id={`category-${category.id}`}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          className={`${fieldInput} h-9`}
        />
        <button type="submit" disabled={!isChanged} className={buttonSecondary}>
          Save
        </button>
      </form>
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onMove(category.id, -1)}
          disabled={isFirst}
          aria-label={`Move ${category.name} up`}
          className={buttonSecondary}
        >
          Up
        </button>
        <button
          type="button"
          onClick={() => onMove(category.id, 1)}
          disabled={isLast}
          aria-label={`Move ${category.name} down`}
          className={buttonSecondary}
        >
          Down
        </button>
        <button type="button" onClick={() => onDelete(category)} className={buttonDanger}>
          Delete
          <span className="sr-only"> {category.name}</span>
        </button>
      </div>
    </li>
  );
}

export function CategoryManager({ categories }: { categories: CategoryItem[] }) {
  const actions = useCategoryActions();
  const [newName, setNewName] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<unknown>) {
    setError(null);
    try {
      await action();
      return true;
    } catch (caught) {
      setError(errorMessage(caught));
      return false;
    }
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = newName.trim();
    if (!name) return;
    if (await run(() => actions.create(name))) setNewName('');
  }

  function handleRename(id: string, name: string) {
    void run(() => actions.rename(id, name));
  }

  function handleMove(id: string, direction: -1 | 1) {
    const ids = categories.map((category) => category.id);
    const index = ids.indexOf(id);
    const target = index + direction;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    void run(() => actions.reorder(ids));
  }

  function handleDelete(category: CategoryItem) {
    if (!window.confirm(`Delete the category “${category.name}”? Its skills become uncategorised.`)) return;
    void run(() => actions.remove(category.id));
  }

  return (
    <div className="flex flex-col gap-5">
      <p className="max-w-prose text-sm leading-relaxed text-muted-foreground">
        Categories group skills in the library. Imports create them from folder names. Rename, reorder, or delete them
        here. Deleting a category keeps its skills and moves them to Uncategorised.
      </p>

      {categories.length === 0 ? (
        <p className="text-sm text-muted-foreground">No categories yet. Import skills or add one below.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {categories.map((category, index) => (
            <CategoryRow
              key={category.id}
              category={category}
              isFirst={index === 0}
              isLast={index === categories.length - 1}
              onRename={handleRename}
              onMove={handleMove}
              onDelete={handleDelete}
            />
          ))}
        </ul>
      )}

      <form onSubmit={handleCreate} className="flex flex-col gap-2 sm:flex-row">
        <label htmlFor="new-category" className="sr-only">
          New category name
        </label>
        <input
          id="new-category"
          value={newName}
          onChange={(event) => setNewName(event.target.value)}
          placeholder="New category name"
          className={fieldInput}
        />
        <button type="submit" disabled={!newName.trim()} className={buttonPrimary}>
          Add category
        </button>
      </form>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
