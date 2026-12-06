export const SKILL_FILE_NAME = 'SKILL.md';
export const SKILL_ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/;

export interface SkillSummary {
  id: string;
  slug: string;
  name: string;
  description: string;
  updatedAt: string;
  categoryId: string | null;
  categoryName: string | null;
  importedFrom: string | null;
}

export interface SkillDocument extends SkillSummary {
  content: string;
  aiReviewedAt: number | null;
}

export interface SkillVersion {
  id: string;
  content: string;
  createdAt: string;
}

export function toSkillId(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
    .replace(/-+$/, '');
}

export function toTitle(id: string): string {
  return id
    .split('-')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

export function readFrontmatterValue(content: string, key: string): string | null {
  const block = /^---\r?\n([\s\S]*?)\r?\n---/.exec(content);
  if (!block) return null;
  const line = new RegExp(`^${key}:[ \\t]*(.*)$`, 'm').exec(block[1]);
  const value = line?.[1].trim().replace(/^(['"])(.*)\1$/, '$2').trim();
  return value && value !== '>' && value !== '|' ? value : null;
}

export function deriveSkillName(content: string, fallback: string): string {
  return readFrontmatterValue(content, 'name') ?? /^#\s+(.+)$/m.exec(content)?.[1]?.trim() ?? fallback;
}

export interface SkillBrief {
  name: string;
  purpose: string;
  triggers: string;
  steps: string;
}

const lines = (text: string) =>
  text
    .split('\n')
    .map((line) => line.trim().replace(/^(?:[-*•]|\d+[.)])\s*/, '').trim())
    .filter(Boolean);
const sentence = (text: string) => (/[.!?]$/.test(text) ? text : `${text}.`);
const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);
// A plain YAML scalar cannot hold ": " or " #", or start with a quote, bracket or indicator.
const yamlString = (text: string) => (/:\s|\s#|^[\s'"[\]{}>|*&!%@`,?-]/.test(text) ? JSON.stringify(text) : text);

/** The answers from the New skill walkthrough, written as a SKILL.md with frontmatter, triggers and numbered steps. */
export function buildSkillFromBrief(brief: SkillBrief): string {
  const title = brief.name.trim();
  const id = toSkillId(title) || 'skill';
  const purpose = brief.purpose.trim().replace(/\s+/g, ' ');
  const triggers = lines(brief.triggers);
  const steps = lines(brief.steps);
  const description = [
    purpose && sentence(purpose),
    triggers.length > 0 && sentence(`Use when ${triggers.map((trigger) => lowerFirst(trigger).replace(/[.!?]$/, '')).join('; ')}`),
  ]
    .filter(Boolean)
    .join(' ');

  return `---
name: ${id}
description: ${yamlString(description || 'Describe what this skill does and when an agent should use it.')}
---

# ${title || toTitle(id)}

## When to use

${triggers.length > 0 ? triggers.map((trigger) => `- ${sentence(trigger)}`).join('\n') : 'Describe the requests that should trigger this skill.'}

## Workflow

${steps.length > 0 ? steps.map((step, index) => `${index + 1}. ${sentence(step)}`).join('\n') : 'Describe the steps the agent should follow, in order.'}
`;
}

export function buildSkillTemplate(id: string, title: string): string {
  return `---
name: ${id}
description: Describe what this skill does and when an agent should use it.
---

# ${title}

## When to use

Describe the requests that should trigger this skill.

## Workflow

Describe the steps the agent should follow, in order.
`;
}
