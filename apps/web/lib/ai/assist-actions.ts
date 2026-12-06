export const ASSIST_ACTIONS = ['improve', 'clarify', 'shorten', 'expand', 'rewrite'] as const;

export type AssistAction = (typeof ASSIST_ACTIONS)[number];

export const ASSIST_LABELS: Record<AssistAction, string> = {
  improve: 'Improve',
  clarify: 'Clarify',
  shorten: 'Shorten',
  expand: 'Expand',
  rewrite: 'Rewrite',
};

export const ASSIST_GUIDANCE: Record<AssistAction, string> = {
  improve: 'Make the passage clearer, more direct, and more precise. Keep its length roughly the same.',
  clarify: 'Remove ambiguity. State the exact conditions, criteria, or values the agent needs in order to act.',
  shorten: 'Cut the passage to about half its length. Keep every instruction and constraint.',
  expand:
    'Add the concrete detail an agent needs to act correctly, such as steps, criteria, or a short example. Do not add new requirements.',
  rewrite: 'Restructure the passage and reword it from scratch while keeping the same meaning and requirements.',
};

export function isAssistAction(value: unknown): value is AssistAction {
  return typeof value === 'string' && (ASSIST_ACTIONS as readonly string[]).includes(value);
}
