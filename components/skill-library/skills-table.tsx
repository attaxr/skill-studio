'use client';

import Link from 'next/link';
import { useCategoryActions } from '@/lib/hooks/use-library';
import { errorMessage, useSkillMutations } from '@/lib/hooks/use-skills';
import type { SkillSummary } from '@/lib/skills/model';
import { MoreHorizontal, PenLine, Trash2 } from 'lucide-react';
import { confirm } from '@ui-sdk/react/alert-dialog';
import { Menu, MenuContent, MenuItem, MenuItemIcon, MenuSeparator, MenuTrigger } from '@ui-sdk/react/menu';
import { toast } from '@ui-sdk/react/toast';
import { ChoiceSelect } from '@/components/ui/choice-select';
import { cn } from '@/lib/utils';
import type { SkillHealth } from './analyse-all-button';

interface CategoryOption {
  id: string;
  name: string;
}

interface SkillsTableProps {
  skills: SkillSummary[];
  categories: CategoryOption[];
  health: Map<string, SkillHealth> | null;
  onError: (message: string) => void;
}

const UNCATEGORISED = 'none';

function sourceLabel(importedFrom: string | null): string {
  if (!importedFrom) return 'Created';
  return importedFrom.startsWith('github:') ? 'GitHub' : 'Upload';
}

function formatUpdated(updatedAt: string): string {
  return new Date(updatedAt).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function SkillsTable({ skills, categories, health, onError }: SkillsTableProps) {
  const { removeSkill } = useSkillMutations();
  const { assignSkill } = useCategoryActions();

  async function handleCategoryChange(skill: SkillSummary, categoryId: string) {
    try {
      await assignSkill(skill.id, categoryId === UNCATEGORISED ? null : categoryId);
    } catch (caught) {
      onError(errorMessage(caught));
    }
  }

  async function handleDelete(skill: SkillSummary) {
    const agreed = await confirm({
      title: `Delete “${skill.name}”?`,
      description: 'The skill and its version history are removed. This cannot be undone.',
      confirmLabel: 'Delete skill',
    });
    if (!agreed) return;
    try {
      await removeSkill(skill.id);
      toast(`Deleted “${skill.name}”`);
    } catch (caught) {
      onError(errorMessage(caught));
    }
  }

  const categoryChoices = [
    { value: UNCATEGORISED, label: 'Uncategorized' },
    ...categories.map((category) => ({ value: category.id, label: category.name })),
  ];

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
            {health && (
              <th scope="col" className="px-4 py-3 font-medium">
                Score
              </th>
            )}
            <th scope="col" className="w-12 px-2 py-3">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody className="block divide-y divide-border lg:table-row-group">
          {skills.map((skill) => (
            <tr key={skill.id} className="flex flex-col gap-3 px-4 py-4 lg:table-row lg:p-0 lg:align-top">
              <th scope="row" className="block font-normal lg:table-cell lg:px-4 lg:py-3">
                <Link
                  href={`/skills/${skill.id}`}
                  className="block font-medium text-foreground no-underline underline-offset-4 hover:text-primary hover:underline"
                >
                  {skill.name}
                </Link>
                <span className="block font-mono text-xs break-words text-muted-foreground">
                  {skill.slug} · {sourceLabel(skill.importedFrom)}
                </span>
              </th>
              <td className="block lg:table-cell lg:px-4 lg:py-3">
                <ChoiceSelect
                  aria-label={`Category for ${skill.name}`}
                  items={categoryChoices}
                  value={skill.categoryId ?? UNCATEGORISED}
                  onValueChange={(next) => void handleCategoryChange(skill, next)}
                  className="lg:w-44"
                />
              </td>
              <td className="block leading-relaxed text-muted-foreground lg:table-cell lg:max-w-sm lg:px-4 lg:py-3">
                <p className="line-clamp-2">{skill.description}</p>
              </td>
              <td className="block text-xs text-muted-foreground lg:table-cell lg:whitespace-nowrap lg:px-4 lg:py-3 lg:text-sm">
                <span className="lg:hidden">Updated </span>
                {formatUpdated(skill.updatedAt)}
              </td>
              {health && <HealthCell health={health.get(skill.id)} />}
              <td className="block lg:table-cell lg:px-2 lg:py-2.5 lg:text-right">
                <Menu>
                  <MenuTrigger data-variant="ghost" aria-label={`Actions for ${skill.name}`} className="size-8 px-0">
                    <MoreHorizontal aria-hidden="true" className="size-4" />
                  </MenuTrigger>
                  <MenuContent align="end">
                    <MenuItem render={<Link href={`/skills/${skill.id}`} />}>
                      <MenuItemIcon>
                        <PenLine aria-hidden="true" className="size-4" />
                      </MenuItemIcon>
                      Edit
                    </MenuItem>
                    <MenuSeparator />
                    <MenuItem destructive onSelect={() => void handleDelete(skill)}>
                      <MenuItemIcon>
                        <Trash2 aria-hidden="true" className="size-4" />
                      </MenuItemIcon>
                      Delete
                    </MenuItem>
                  </MenuContent>
                </Menu>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function HealthCell({ health }: { health: SkillHealth | undefined }) {
  if (!health) return <td className="block text-xs text-muted-foreground lg:table-cell lg:px-4 lg:py-3">Not analysed</td>;
  const issues = [
    health.errors > 0 && { label: `${health.errors} ${health.errors === 1 ? 'error' : 'errors'}`, tone: 'text-destructive' },
    health.warnings > 0 && { label: `${health.warnings} ${health.warnings === 1 ? 'warning' : 'warnings'}`, tone: '' },
    health.suggestions > 0 && { label: `${health.suggestions} ${health.suggestions === 1 ? 'suggestion' : 'suggestions'}`, tone: '' },
  ].filter((issue) => issue !== false);
  return (
    <td className="block lg:table-cell lg:whitespace-nowrap lg:px-4 lg:py-3">
      <span className="text-sm font-semibold tabular-nums text-foreground">
        <span className="font-normal text-muted-foreground lg:hidden">Score </span>
        {health.score}
      </span>
      <span className="block text-xs text-muted-foreground">
        {issues.length === 0
          ? 'No issues'
          : issues.map((issue, index) => (
              <span key={issue.label} className={cn(issue.tone)}>
                {index > 0 && ' · '}
                {issue.label}
              </span>
            ))}
      </span>
    </td>
  );
}
