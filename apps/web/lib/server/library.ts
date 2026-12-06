import { cacheLife, cacheTag } from 'next/cache';
import { fetchQuery } from '@/lib/server/convex';
import { api } from '@/convex/_generated/api';
import type { Id } from '@/convex/_generated/dataModel';

export const LIBRARY_TAG = 'skills';
export const skillTag = (id: string) => `skill:${id}`;

const hasConvex = () => Boolean(process.env.NEXT_PUBLIC_CONVEX_URL);

// Seeds the first paint. The client then subscribes to live Convex data through TanStack Query.
export async function getCachedLibrary() {
  'use cache';
  cacheTag(LIBRARY_TAG);
  if (!hasConvex()) {
    cacheLife('minutes');
    return null;
  }
  try {
    const skills = await fetchQuery(api.skills.list, {});
    cacheLife('hours');
    return skills;
  } catch {
    cacheLife('minutes');
    return null;
  }
}

export async function getCachedSkill(id: string) {
  'use cache';
  cacheTag(LIBRARY_TAG, skillTag(id));
  if (!hasConvex()) {
    cacheLife('minutes');
    return undefined;
  }
  try {
    const skill = await fetchQuery(api.skills.get, { id: id as Id<'skills'> });
    cacheLife('hours');
    return skill;
  } catch {
    cacheLife('minutes');
    return undefined;
  }
}
