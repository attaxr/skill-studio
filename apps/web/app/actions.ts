'use server';

import { revalidateTag } from 'next/cache';
import { fetchAction } from '@/lib/server/convex';
import { ConvexError } from 'convex/values';
import { api } from '@/convex/_generated/api';
import type { Id } from '@/convex/_generated/dataModel';
import type { AssistAction } from '@/lib/ai/assist-actions';
import type { TextChange } from '@/lib/editing/changes';
import { LIBRARY_TAG, skillTag } from '@/lib/server/library';

export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: string };

function failure(error: unknown): { ok: false; error: string } {
  return {
    ok: false,
    error: error instanceof ConvexError && typeof error.data === 'string' ? error.data : 'Something went wrong. Try again.',
  };
}

// Convex pushes live data to open pages; this only keeps the server-rendered first paint fresh.
export async function revalidateLibrary(skillId?: string) {
  revalidateTag(LIBRARY_TAG, 'max');
  if (skillId) revalidateTag(skillTag(skillId), 'max');
}

export async function reviewSkill(skillId: string, content: string): Promise<ActionResult<{ count: number; provider: string }>> {
  try {
    return { ok: true, data: await fetchAction(api.ai.review, { skillId: skillId as Id<'skills'>, content }) };
  } catch (error) {
    return failure(error);
  }
}

export async function assistSelection(input: {
  action: AssistAction;
  selection: string;
  document: string;
}): Promise<ActionResult<{ replacement: string; provider: string }>> {
  try {
    return { ok: true, data: await fetchAction(api.ai.assist, input) };
  } catch (error) {
    return failure(error);
  }
}

export async function composeIntoSkill(input: {
  prompt: string;
  document: string;
  from: number;
  to: number;
}): Promise<ActionResult<{ changes: TextChange[]; provider: string }>> {
  try {
    return { ok: true, data: await fetchAction(api.ai.compose, input) };
  } catch (error) {
    return failure(error);
  }
}

export async function enhancePrompt(input: { prompt: string; document: string }): Promise<ActionResult<{ prompt: string; provider: string }>> {
  try {
    return { ok: true, data: await fetchAction(api.ai.enhancePrompt, input) };
  } catch (error) {
    return failure(error);
  }
}
