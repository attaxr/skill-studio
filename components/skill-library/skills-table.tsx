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
  'h-9 max-w-44 rounded-md border border-input bg-background px-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-ring';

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
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full min-w-[36rem] border-collapse text-left text-sm">
        <caption className="sr-only">Skills in your library</caption>
        <thead className="bg-muted text-xs uppercase tracking-wide text-muted-foreground">
          <tr>
            <th scope="col" className="px-4 py-3 font-medium">
              Skill
            </th>
            <th scope="col" className="px-4 py-3 font-medium">
              Category
            </th>
            <th scope="col" className="hidden px-4 py-3 font-medium md:table-cell">
              Description
            </th>
            <th scope="col" className="hidden px-4 py-3 font-medium lg:table-cell">
              Updated
            </th>
            <th scope="col" className="px-4 py-3">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {skills.map((skill) => (
            <tr key={skill.id} className="align-top">
              <th scope="row" className="px-4 py-3 font-normal">
                <span className="block font-medium text-foreground">{skill.name}</span>
                <span className="block font-mono text-xs text-muted-foreground">{skill.slug}</span>
                <span className="mt-1 inline-block rounded-sm bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
                  {sourceLabel(skill.importedFrom)}
                </span>
              </th>
              <td className="px-4 py-3">
                <label className="sr-only" htmlFor={`category-${skill.id}`}>
                  Category for {skill.name}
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
              <td className="hidden max-w-md px-4 py-3 text-muted-foreground md:table-cell">
                <p className="line-clamp-2 leading-relaxed">{skill.description}</p>
              </td>
              <td className="hidden whitespace-nowrap px-4 py-3 text-muted-foreground lg:table-cell">
                {formatUpdated(skill.updatedAt)}
              </td>
              <td className="px-4 py-3">
                <div className="flex justify-end gap-2">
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
