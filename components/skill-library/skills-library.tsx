'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { useCategories, useGithubStatus } from '@/lib/hooks/use-library';
import { errorMessage, useSkillLibrary, useSkillMutations } from '@/lib/hooks/use-skills';
import { buttonPrimary, buttonSecondary, fieldInput } from '@/components/skill-studio/ui-classes';
import { CategoryManager } from './category-manager';
import { GithubLogo } from './github-logo';
import { GithubPanel } from './github-panel';
import { ImportPanel } from './import-panel';
import { SkillsTable } from './skills-table';

type Panel = 'import' | 'github' | 'categories';
const ALL_CATEGORIES = 'all';
const UNCATEGORISED = 'none';

function EmptyLibrary({ onError }: { onError: (message: string) => void }) {
  const { seedStarters } = useSkillMutations();

  async function addStarters() {
    try {
      await seedStarters();
    } catch (caught) {
      onError(errorMessage(caught));
    }
  }

  return (
    <div className="flex flex-col items-start gap-3 rounded-lg border border-dashed border-border p-6">
      <p className="text-base font-medium text-foreground">No skills yet</p>
      <p className="max-w-prose text-sm leading-relaxed text-muted-foreground">
        Create one with New skill, import a folder or ZIP, or connect GitHub to bring in existing SKILL.md files.
      </p>
      <button type="button" onClick={addStarters} className={buttonSecondary}>
        Add starter skills
      </button>
    </div>
  );
}

export function SkillsLibrary() {
  const router = useRouter();
  const skills = useSkillLibrary();
  const categories = useCategories();
  const github = useGithubStatus();
  const { createSkill } = useSkillMutations();

  const [panel, setPanel] = useState<Panel | null>(null);
  const [newName, setNewName] = useState('');
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState(ALL_CATEGORIES);
  const [error, setError] = useState<string | null>(null);

  function togglePanel(next: Panel) {
    setPanel((current) => (current === next ? null : next));
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = newName.trim();
    if (!name) return;
    setError(null);
    try {
      const id = await createSkill(name);
      router.push(`/skills/${id}`);
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }

  const needle = query.trim().toLowerCase();
  const visibleSkills = (skills ?? []).filter((skill) => {
    const matchesCategory =
      categoryFilter === ALL_CATEGORIES ||
      (categoryFilter === UNCATEGORISED ? skill.categoryId === null : skill.categoryId === categoryFilter);
    const matchesQuery =
      needle === '' || [skill.name, skill.slug, skill.description].some((text) => text.toLowerCase().includes(needle));
    return matchesCategory && matchesQuery;
  });

  const categoryOptions = categories ?? [];
  const isConnected = github?.connected ?? false;
  const countLabel =
    skills === undefined ? 'Loading skills…' : `${skills.length} skill${skills.length === 1 ? '' : 's'} in your library`;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-6xl flex-col gap-6 px-4 py-6 md:px-6 md:py-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <p className="font-mono text-xs uppercase tracking-wide text-muted-foreground">Skill Studio</p>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Skills</h1>
          <p className="text-sm text-muted-foreground">{countLabel}</p>
        </div>
        <div role="group" aria-label="Library tools" className="flex flex-wrap gap-2">
          <button
            type="button"
            aria-expanded={panel === 'import'}
            aria-controls="library-panel"
            onClick={() => togglePanel('import')}
            className={buttonSecondary}
          >
            Import skills
          </button>
          <button
            type="button"
            aria-expanded={panel === 'github'}
            aria-controls="library-panel"
            onClick={() => togglePanel('github')}
            className={buttonSecondary}
          >
            <GithubLogo />
            {isConnected ? `GitHub: @${github?.login}` : 'Connect GitHub'}
          </button>
          <button
            type="button"
            aria-expanded={panel === 'categories'}
            aria-controls="library-panel"
            onClick={() => togglePanel('categories')}
            className={buttonSecondary}
          >
            Categories
          </button>
        </div>
      </header>

      {panel && (
        <section id="library-panel" aria-label={panel === 'import' ? 'Import skills' : panel === 'github' ? 'GitHub' : 'Categories'} className="rounded-lg border border-border bg-muted/40 p-4 md:p-6">
          {panel === 'import' && <ImportPanel />}
          {panel === 'github' && <GithubPanel />}
          {panel === 'categories' && <CategoryManager categories={categoryOptions} />}
        </section>
      )}

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <section aria-labelledby="skills-heading" className="flex flex-col gap-4">
        <h2 id="skills-heading" className="sr-only">
          Your skills
        </h2>

        <div className="flex flex-wrap items-end gap-3">
          <form onSubmit={handleCreate} className="flex min-w-0 flex-1 flex-wrap items-end gap-2 sm:flex-initial">
            <div className="flex min-w-0 flex-col gap-1">
              <label htmlFor="new-skill" className="text-xs font-medium text-muted-foreground">
                New skill
              </label>
              <input
                id="new-skill"
                value={newName}
                onChange={(event) => setNewName(event.target.value)}
                placeholder="e.g. Incident summaries"
                className={`${fieldInput} sm:w-64`}
              />
            </div>
            <button type="submit" disabled={!newName.trim()} className={buttonPrimary}>
              Create
            </button>
          </form>

          {skills && skills.length > 0 && (
            <div className="flex min-w-0 flex-1 flex-wrap items-end gap-3 sm:justify-end">
              <div className="flex min-w-0 flex-col gap-1">
                <label htmlFor="skill-search" className="text-xs font-medium text-muted-foreground">
                  Search
                </label>
                <input
                  id="skill-search"
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Name, id, or description"
                  className={`${fieldInput} sm:w-64`}
                />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="category-filter" className="text-xs font-medium text-muted-foreground">
                  Category
                </label>
                <select
                  id="category-filter"
                  value={categoryFilter}
                  onChange={(event) => setCategoryFilter(event.target.value)}
                  className="h-11 rounded-md border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-ring md:h-9"
                >
                  <option value={ALL_CATEGORIES}>All categories</option>
                  <option value={UNCATEGORISED}>Uncategorised</option>
                  {categoryOptions.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </div>

        {skills === undefined && (
          <p role="status" className="text-sm text-muted-foreground">
            Loading your skills…
          </p>
        )}
        {skills?.length === 0 && <EmptyLibrary onError={setError} />}
        {skills && skills.length > 0 && visibleSkills.length === 0 && (
          <p className="rounded-lg border border-border p-6 text-sm text-muted-foreground">
            No skills match these filters.
          </p>
        )}
        {visibleSkills.length > 0 && (
          <SkillsTable skills={visibleSkills} categories={categoryOptions} onError={setError} />
        )}
      </section>
    </main>
  );
}
