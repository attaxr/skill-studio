'use client';

import { convexQuery, useConvexAction, useConvexMutation } from '@convex-dev/react-query';
import { useMutation, useQuery } from '@tanstack/react-query';
import { api } from '@/convex/_generated/api';

export function useAiProviders() {
  return useQuery(convexQuery(api.aiProviders.list, {})).data;
}

export function useAiProviderActions() {
  return {
    save: useMutation({ mutationFn: useConvexAction(api.aiProviders.save) }).mutateAsync,
    remove: useMutation({ mutationFn: useConvexMutation(api.aiProviders.remove) }).mutateAsync,
    test: useMutation({ mutationFn: useConvexAction(api.aiProviders.test) }).mutateAsync,
    setDefault: useMutation({ mutationFn: useConvexMutation(api.aiProviders.setDefault) }).mutateAsync,
  };
}
