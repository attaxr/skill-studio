'use client';

import { convexQuery, useConvexAction, useConvexMutation } from '@convex-dev/react-query';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/convex/_generated/api';
import type { Id } from '@/convex/_generated/dataModel';
import { useRevalidating } from './use-skills';

export function useCategories() {
  return useQuery(convexQuery(api.categories.list, {})).data;
}

export function useGithubStatus() {
  return useQuery(convexQuery(api.github.status, {})).data;
}

export function useCategoryActions() {
  const create = useRevalidating(useConvexMutation(api.categories.create));
  const rename = useRevalidating(useConvexMutation(api.categories.rename));
  const reorder = useRevalidating(useConvexMutation(api.categories.reorder));
  const remove = useRevalidating(useConvexMutation(api.categories.remove));
  const assign = useRevalidating(useConvexMutation(api.categories.assignSkill), (args) => args.skillId);

  return {
    create: (name: string) => create({ name }),
    rename: (id: string, name: string) => rename({ id: id as Id<'categories'>, name }),
    reorder: (ids: string[]) => reorder({ ids: ids as Id<'categories'>[] }),
    remove: (id: string) => remove({ id: id as Id<'categories'> }),
    assignSkill: (skillId: string, categoryId: string | null) =>
      assign({ skillId: skillId as Id<'skills'>, categoryId: categoryId as Id<'categories'> | null }),
  };
}

export function useImportSkills() {
  return useRevalidating(useConvexMutation(api.imports.importSkills));
}

export function useGithubActions() {
  const connect = useRevalidating(useConvexAction(api.github.connect));
  const disconnect = useRevalidating(useConvexMutation(api.github.disconnect));
  const listRepositories = useConvexAction(api.github.listRepositories);
  const importRepository = useRevalidating(useConvexAction(api.github.importRepository));

  return {
    connect: (token: string) => connect({ token }),
    disconnect: () => disconnect({}),
    listRepositories: () => listRepositories({}),
    importRepository: (owner: string, name: string) => importRepository({ owner, name }),
  };
}
