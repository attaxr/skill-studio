'use client';

import { useState, type SubmitEvent } from 'react';
import { useCategoryActions } from '@/lib/hooks/use-library';
import { errorMessage } from '@/lib/hooks/use-skills';
import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import { Button } from '@ui-sdk/react/button';
import { confirm } from '@ui-sdk/react/alert-dialog';
import { Input } from '@ui-sdk/react/input';
import { IconButton } from '@/components/ui/icon-button';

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

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isChanged) onRename(category.id, draft);
  }

  return (
    <li className="flex items-center gap-1 py-1.5">
      <form onSubmit={handleSubmit} className="flex min-w-0 flex-1 items-center gap-2">
        <Input
          aria-label={`Name for category ${category.name}`}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          className="min-w-0 flex-1"
        />
        {isChanged && (
          <Button type="submit" data-size="sm">
            Rename
          </Button>
        )}
      </form>
      <IconButton label={`Move ${category.name} up`} disabled={isFirst} onClick={() => onMove(category.id, -1)}>
        <ArrowUp aria-hidden="true" className="size-4" />
      </IconButton>
      <IconButton label={`Move ${category.name} down`} disabled={isLast} onClick={() => onMove(category.id, 1)}>
        <ArrowDown aria-hidden="true" className="size-4" />
      </IconButton>
      <IconButton label={`Delete ${category.name}`} onClick={() => onDelete(category)}>
        <Trash2 aria-hidden="true" className="size-4" />
      </IconButton>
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

  async function handleCreate(event: SubmitEvent<HTMLFormElement>) {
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

  async function handleDelete(category: CategoryItem) {
    const agreed = await confirm({
      title: `Delete the category “${category.name}”?`,
      description: 'Its skills stay in the library and become uncategorized.',
      confirmLabel: 'Delete category',
    });
    if (agreed) void run(() => actions.remove(category.id));
  }

  return (
    <div className="flex flex-col gap-5">
      {categories.length === 0 ? (
        <p className="text-sm text-muted-foreground">No categories yet. Imports create them from folder names, or add one below.</p>
      ) : (
        <ul className="flex flex-col">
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

      <form onSubmit={handleCreate} className="flex flex-col gap-2 border-t border-border pt-4 sm:flex-row">
        <Input
          aria-label="New category name"
          value={newName}
          onChange={(event) => setNewName(event.target.value)}
          placeholder="New category name"
          className="min-w-0 flex-1"
        />
        <Button type="submit" disabled={!newName.trim()}>
          Add category
        </Button>
      </form>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
