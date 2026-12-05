'use client';

import Link from 'next/link';
import { useCategoryActions } from '@/lib/hooks/use-library';
import { errorMessage, useSkillMutations } from '@/lib/hooks/use-skills';
import type { SkillSummary } from '@/lib/skills/model';
import { buttonDanger, buttonSecondary } from '@/components/skill-studio/ui-classes';

interface CategoryOption {
  id: string;
  name: string;
}

interface SkillsTableProps {
  skills: SkillSummary[];
  categories: CategoryOption[];
  onError: (message: string) => void;
}

const SELECT_CLASS =
  'h-11 w-full rounded-md border border-input bg-background px-3 text-base text-foreground focus-visible:outline-2 focus-visible:outline-ring lg:h-9 lg:w-44 lg:px-2 lg:text-sm';

function sourceLabel(importedFrom: string | null): string {
  if (!importedFrom) return 'Created';
  return importedFrom.startsWith('github:') ? 'GitHub' : 'Upload';
}

function formatUpdated(updatedAt: string): string {
  return new Date(updatedAt).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function SkillsTable({ skills, categories, onError }: SkillsTableProps) {
  const { removeSkill } = useSkillMutations();
  const { assignSkill } = useCategoryActions();

  async function handleCategoryChange(skill: SkillSummary, categoryId: string) {
    try {
      await assignSkill(skill.id, categoryId || null);
    } catch (caught) {
      onError(errorMessage(caught));
    }
  }

  async function handleDelete(skill: SkillSummary) {
    if (!window.confirm(`Delete “${skill.name}”? This cannot be undone.`)) return;
    try {
      await removeSkill(skill.id);
    } catch (caught) {
      onError(errorMessage(caught));
    }
  }

  return (
    <div className="overflow-hidden rounded-lg border border-border">
      <table className="w-full border-collapse text-left text-sm">
        <caption className="sr-only">Skills in your library</caption>
        <thead className="sr-only bg-muted text-xs uppercase tracking-wide text-muted-foreground lg:not-sr-only lg:table-header-group">
          <tr>
            <th scope="col" className="px-4 py-3 font-medium">
              Skill
            </th>
            <th scope="col" className="px-4 py-3 font-medium">
              Category
            </th>
            <th scope="col" className="px-4 py-3 font-medium">
              Description
            </th>
            <th scope="col" className="px-4 py-3 font-medium">
              Updated
            </th>
            <th scope="col" className="px-4 py-3">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody className="block divide-y divide-border lg:table-row-group">
          {skills.map((skill) => (
            <tr key={skill.id} className="flex flex-col gap-3 px-4 py-4 lg:table-row lg:p-0 lg:align-top">
              <th scope="row" className="block font-normal lg:table-cell lg:px-4 lg:py-3">
                <span className="block font-medium text-foreground">{skill.name}</span>
                <span className="block break-all font-mono text-xs text-muted-foreground">{skill.slug}</span>
                <span className="mt-1 inline-block rounded-sm bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
                  {sourceLabel(skill.importedFrom)}
                </span>
              </th>
              <td className="block lg:table-cell lg:px-4 lg:py-3">
                <label htmlFor={`category-${skill.id}`} className="mb-1.5 block text-sm font-medium text-foreground lg:sr-only">
                  Category
                  <span className="sr-only"> for {skill.name}</span>
                </label>
                <select
                  id={`category-${skill.id}`}
                  value={skill.categoryId ?? ''}
                  onChange={(event) => void handleCategoryChange(skill, event.target.value)}
                  className={SELECT_CLASS}
                >
                  <option value="">Uncategorised</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </td>
              <td className="block leading-relaxed text-muted-foreground lg:table-cell lg:max-w-sm lg:px-4 lg:py-3">
                <p className="line-clamp-2">{skill.description}</p>
              </td>
              <td className="block text-xs text-muted-foreground lg:table-cell lg:whitespace-nowrap lg:px-4 lg:py-3 lg:text-sm">
                <span className="lg:hidden">Updated </span>
                {formatUpdated(skill.updatedAt)}
              </td>
              <td className="block lg:table-cell lg:px-4 lg:py-3">
                <div className="grid grid-cols-2 gap-2 lg:flex lg:justify-end">
                  <Link href={`/skills/${skill.id}`} className={buttonSecondary}>
                    Edit
                    <span className="sr-only"> {skill.name}</span>
                  </Link>
                  <button type="button" onClick={() => void handleDelete(skill)} className={buttonDanger}>
                    Delete
                    <span className="sr-only"> {skill.name}</span>
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
