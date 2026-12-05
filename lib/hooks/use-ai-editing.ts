import type { AiFinding } from '@/lib/analysis/types';
import type { AssistAction } from '@/lib/ai/assist-actions';

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = data && typeof data === 'object' && 'error' in data ? String(data.error) : 'The request failed.';
    throw new Error(message);
  }
  return data as T;
}

export function requestAiReview(content: string) {
  return postJson<{ findings: AiFinding[] }>('/api/skills/review', { content });
}

export function requestSelectionEdit(input: { action: AssistAction; selection: string; document: string }) {
  return postJson<{ replacement: string }>('/api/skills/assist', input);
}
