import useSWR from 'swr';
import type { SkillDocument, SkillLibrary, SkillSummary } from '@/lib/skills/model';

export const SKILLS_KEY = '/api/skills';
export const skillKey = (id: string) => `/api/skills/${encodeURIComponent(id)}`;

export class ApiError extends Error {}

function jsonInit(method: string, payload: unknown): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  };
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      typeof body === 'object' && body !== null && 'error' in body && typeof body.error === 'string'
        ? body.error
        : `The request failed (${response.status}).`;
    throw new ApiError(message);
  }
  return body as T;
}

export function useSkillLibrary() {
  return useSWR<SkillLibrary, ApiError>(SKILLS_KEY, () => request<SkillLibrary>(SKILLS_KEY));
}

export function useSkillDocument(id: string) {
  return useSWR<SkillDocument, ApiError>(skillKey(id), () => request<SkillDocument>(skillKey(id)));
}

export const createSkill = (name: string) => request<SkillSummary>(SKILLS_KEY, jsonInit('POST', { name }));

export const saveSkillContent = (id: string, content: string) =>
  request<SkillSummary>(skillKey(id), jsonInit('PUT', { content }));

export const deleteSkill = (id: string) => request<{ ok: true }>(skillKey(id), { method: 'DELETE' });

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong. Try again.';
}
