'use client';

import { useAction, useMutation, useQuery } from 'convex/react';
import { api } from '@/convex/_generated/api';

export function useAiProviders() {
  return useQuery(api.aiProviders.list, {});
}

export function useAiProviderActions() {
  const save = useAction(api.aiProviders.save);
  const remove = useMutation(api.aiProviders.remove);
  const test = useAction(api.aiProviders.test);
  return { save, remove, test };
}
