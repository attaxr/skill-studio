'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type SubmitEvent, type ReactNode } from 'react';
import { Download, Plus, Search, Tags, Upload, X } from 'lucide-react';
import { Button } from '@ui-sdk/react/button';
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@ui-sdk/react/dialog';
import { Field, FieldDescription, FieldLabel } from '@ui-sdk/react/field';
import { Input } from '@ui-sdk/react/input';
import { ChoiceSelect } from '@/components/ui/choice-select';
import { useCategories, useGithubStatus } from '@/lib/hooks/use-library';
import { errorMessage, useSkillLibrary, useSkillMutations } from '@/lib/hooks/use-skills';
import type { LibraryData } from '@/lib/hooks/use-skills';
import { CategoryManager } from './category-manager';
import { ExportPanel } from './export-panel';
import { AnalyseAllButton, type SkillHealth } from './analyse-all-button';
import { FixAllButton } from './fix-all-button';
import { GithubLogo } from './github-logo';
import { ImportPanel } from './import-panel';
import { SkillsTable } from './skills-table';

const ALL_CATEGORIES = 'all';
const UNCATEGORISED = 'none';

interface ToolDialogProps {
  trigger: ReactNode;
  title: string;
  description: string;
  children: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  variant?: 'solid';
  wide?: boolean;
}

function ToolDialog({ trigger, title, description, children, open, onOpenChange, variant, wide }: ToolDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger data-variant={variant}>{trigger}</DialogTrigger>
      <DialogBackdrop />
      <DialogContent className={wide ? 'w-[min(40rem,calc(100vw-2rem))]' : 'w-[min(28rem,calc(100vw-2rem))]'}>
        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription className="text-sm text-muted-foreground">{description}</DialogDescription>
          </div>
          <DialogClose data-variant="ghost" aria-label="Close" className="size-8 shrink-0 px-0">
            <X aria-hidden="true" className="size-4" />
          </DialogClose>
        </div>
        <div className="mt-5">{children}</div>
      </DialogContent>
    </Dialog>
  );
}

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
    <div className="flex flex-col items-start gap-3 rounded-lg border border-dashed border-border p-8">
      <h3 className="text-base font-semibold">No skills yet</h3>
      <p className="max-w-prose text-sm leading-relaxed text-muted-foreground">
        Start with New skill, import a folder or ZIP of SKILL.md files, or add a few starter skills to see how the review works.
      </p>
      <Button onClick={addStarters}>Add starter skills</Button>
    </div>
  );
}

function CreateSkillForm() {
  const router = useRouter();
  const { createSkill } = useSkillMutations();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    setError(null);
    try {
      router.push(`/skills/${await createSkill(trimmed)}`);
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <Field invalid={error !== null}>
        <FieldLabel>Name</FieldLabel>
        <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="Incident summaries" autoFocus />
        <FieldDescription>You can change the name later in the skill’s frontmatter.</FieldDescription>
      </Field>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex justify-end">
        <Button type="submit" data-variant="solid" disabled={!name.trim()}>
          Create and open
        </Button>
      </div>
    </form>
  );
}

export function SkillsLibrary({ initialSkills }: { initialSkills?: LibraryData | null }) {
  const skills = useSkillLibrary(initialSkills ?? undefined);
  const categories = useCategories();
  const github = useGithubStatus();

  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState(ALL_CATEGORIES);
  const [error, setError] = useState<string | null>(null);
  const [health, setHealth] = useState<Map<string, SkillHealth> | null>(null);

  const needle = query.trim().toLowerCase();
  const isFiltered = needle !== '' || categoryFilter !== ALL_CATEGORIES;
  const visibleSkills = (skills ?? []).filter((skill) => {
    const matchesCategory =
      categoryFilter === ALL_CATEGORIES ||
      (categoryFilter === UNCATEGORISED ? skill.categoryId === null : skill.categoryId === categoryFilter);
    const matchesQuery =
      needle === '' || [skill.name, skill.slug, skill.description].some((text) => text.toLowerCase().includes(needle));
    return matchesCategory && matchesQuery;
  });

  const categoryOptions = categories ?? [];
  const filterChoices = [
    { value: ALL_CATEGORIES, label: 'All categories' },
    { value: UNCATEGORISED, label: 'Uncategorized' },
    ...categoryOptions.map((category) => ({ value: category.id, label: category.name })),
  ];
  const hasSkills = skills !== undefined && skills.length > 0;
  const countLabel =
    skills === undefined
      ? 'Loading…'
      : isFiltered
        ? `${visibleSkills.length} of ${skills.length} skills`
        : `${skills.length} ${skills.length === 1 ? 'skill' : 'skills'}`;

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 md:px-8 md:py-10">
      <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Skills</h1>
          <p className="text-sm text-muted-foreground tabular-nums">{countLabel}</p>
        </div>
        <div role="group" aria-label="Library actions" className="flex flex-wrap gap-2 md:justify-end">
          <ToolDialog
            variant="solid"
            trigger={
              <>
                <Plus aria-hidden="true" className="size-4" />
                New skill
              </>
            }
            title="New skill"
            description="Creates a SKILL.md with frontmatter and a starter outline."
          >
            <CreateSkillForm />
          </ToolDialog>
          <ToolDialog
            wide
            trigger={
              <>
                <Upload aria-hidden="true" className="size-4" />
                Import
              </>
            }
            title="Import skills"
            description="Add SKILL.md files from a folder or a ZIP. A skill whose folder name is already in the library is skipped."
          >
            <ImportPanel />
          </ToolDialog>
          {hasSkills && (
            <ToolDialog
              trigger={
                <>
                  <Download aria-hidden="true" className="size-4" />
                  Export
                </>
              }
              title="Export skills"
              description="Writes each skill to its own folder as SKILL.md, ready to copy into a project."
            >
              <ExportPanel totalCount={skills.length} shownIds={isFiltered ? visibleSkills.map((skill) => skill.id) : null} />
            </ToolDialog>
          )}
          <ToolDialog
            trigger={
              <>
                <Tags aria-hidden="true" className="size-4" />
                Categories
              </>
            }
            title="Categories"
            description="Group skills to filter the library and to organize exports."
          >
            <CategoryManager categories={categoryOptions} />
          </ToolDialog>
          <Button render={<Link href="/settings#github" />} data-variant="ghost" className="no-underline">
            <GithubLogo />
            {github?.connected ? `@${github.login}` : 'Connect GitHub'}
          </Button>
        </div>
      </header>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <section aria-labelledby="skills-heading" className="flex flex-col gap-4">
        <h2 id="skills-heading" className="sr-only">
          Your skills
        </h2>

        {hasSkills && (
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative min-w-0 flex-1">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                type="search"
                aria-label="Search skills"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search by name, folder or description"
                className="w-full pl-8"
              />
            </div>
            <ChoiceSelect
              aria-label="Category"
              items={filterChoices}
              value={categoryFilter}
              onValueChange={setCategoryFilter}
              className="sm:w-52"
            />
            <AnalyseAllButton skillIds={visibleSkills.map((skill) => skill.id)} onResults={setHealth} />
            <FixAllButton skillIds={visibleSkills.map((skill) => skill.id)} onFixed={() => setHealth(null)} />
          </div>
        )}

        {skills === undefined && (
          <p role="status" className="text-sm text-muted-foreground">
            Loading your skills…
          </p>
        )}
        {skills?.length === 0 && <EmptyLibrary onError={setError} />}
        {hasSkills && visibleSkills.length === 0 && (
          <div className="flex flex-col items-start gap-2 rounded-lg border border-border p-6">
            <p className="text-sm text-muted-foreground">No skills match these filters.</p>
            <Button
              data-size="sm"
              onClick={() => {
                setQuery('');
                setCategoryFilter(ALL_CATEGORIES);
              }}
            >
              Clear filters
            </Button>
          </div>
        )}
        {visibleSkills.length > 0 && <SkillsTable skills={visibleSkills} categories={categoryOptions} health={health} onError={setError} />}
      </section>
    </main>
  );
}
