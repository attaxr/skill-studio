'use client';

import { useAction, useMutation, useQuery } from 'convex/react';
import { api } from '@/convex/_generated/api';
import type { Id } from '@/convex/_generated/dataModel';

export function useCategories() {
  return useQuery(api.categories.list);
}

export function useGithubStatus() {
  return useQuery(api.github.status);
}

export function useCategoryActions() {
  const createMutation = useMutation(api.categories.create);
  const renameMutation = useMutation(api.categories.rename);
  const reorderMutation = useMutation(api.categories.reorder);
  const removeMutation = useMutation(api.categories.remove);
  const assignMutation = useMutation(api.categories.assignSkill);

  return {
    create: (name: string) => createMutation({ name }),
    rename: (id: string, name: string) => renameMutation({ id: id as Id<'categories'>, name }),
    reorder: (ids: string[]) => reorderMutation({ ids: ids as Id<'categories'>[] }),
    remove: (id: string) => removeMutation({ id: id as Id<'categories'> }),
    assignSkill: (skillId: string, categoryId: string | null) =>
      assignMutation({ skillId: skillId as Id<'skills'>, categoryId: categoryId as Id<'categories'> | null }),
  };
}

export function useImportSkills() {
  const importMutation = useMutation(api.imports.importSkills);
  return (items: Parameters<typeof importMutation>[0]['items']) => importMutation({ items });
}

export function useGithubActions() {
  const connectAction = useAction(api.github.connect);
  const disconnectMutation = useMutation(api.github.disconnect);
  const listRepositoriesAction = useAction(api.github.listRepositories);
  const importRepositoryAction = useAction(api.github.importRepository);

  return {
    connect: (token: string) => connectAction({ token }),
    disconnect: () => disconnectMutation({}),
    listRepositories: () => listRepositoriesAction({}),
    importRepository: (owner: string, name: string) => importRepositoryAction({ owner, name }),
  };
}
