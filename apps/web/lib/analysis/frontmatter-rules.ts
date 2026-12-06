import { parseDocument } from 'yaml';
import { toSkillId } from '../skills/model';
import { makeFinding, splitLines, type DocumentModel, type FrontmatterBlock } from './document';
import { replacementFix } from './fixes';
import type { Finding, TextFix } from './types';

const KNOWN_FIELDS = new Set(['name', 'description', 'license', 'allowed-tools', 'metadata', 'compatibility']);
const NAME_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DEFAULT_DESCRIPTION = 'Describe what this skill does and when an agent should use it.';
const MAX_NAME_LENGTH = 64;
const MAX_DESCRIPTION_LENGTH = 1024;
const MIN_DESCRIPTION_LENGTH = 40;
const MAX_COMPATIBILITY_LENGTH = 500;

interface FieldLine {
  from: number;
  to: number;
  valueFrom: number;
  valueTo: number;
  value: string;
}

interface YamlProblem {
  message: string;
  pos?: [number, number];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readFieldLines(text: string, frontmatter: FrontmatterBlock): Map<string, FieldLine> {
  const fields = new Map<string, FieldLine>();
  for (const line of splitLines(text)) {
    if (line.start < frontmatter.yamlFrom || line.end > frontmatter.yamlTo) continue;
    const match = /^([A-Za-z0-9_-]+):([ \t]*)(.*?)\s*$/.exec(line.text);
    if (!match) continue;
    const valueFrom = line.start + match[1].length + 1 + match[2].length;
    fields.set(match[1], {
      from: line.start,
      to: line.end,
      valueFrom,
      valueTo: valueFrom + match[3].length,
      value: match[3],
    });
  }
  return fields;
}

function quoteValueFix(text: string, position: number): TextFix | undefined {
  const lineStart = position === 0 ? 0 : text.lastIndexOf('\n', position - 1) + 1;
  const newline = text.indexOf('\n', position);
  const lineEnd = newline === -1 ? text.length : newline;
  const match = /^([A-Za-z0-9_-]+:[ \t]+)(.+?)\s*$/.exec(text.slice(lineStart, lineEnd));
  if (!match || /^["'[{|>]/.test(match[2])) return undefined;
  const valueFrom = lineStart + match[1].length;
  return replacementFix(text, valueFrom, valueFrom + match[2].length, JSON.stringify(match[2]), 'Quote the value');
}

function syntaxFinding(text: string, frontmatter: FrontmatterBlock, problem: YamlProblem): Finding {
  const [start = 0, end = start + 1] = problem.pos ?? [];
  const from = frontmatter.yamlFrom + start;
  const to = Math.max(from + 1, frontmatter.yamlFrom + end);
  return makeFinding({
    category: 'frontmatter',
    rule: 'fm-syntax',
    severity: 'error',
    title: 'YAML syntax error',
    explanation: problem.message.split('\n')[0],
    suggestion: 'Wrap the value in double quotes so characters such as a colon are read as text.',
    from,
    to,
    fix: quoteValueFix(text, from),
  });
}

export function analyzeFrontmatter(model: DocumentModel): Finding[] {
  const { text, frontmatter, folderName } = model;
  const firstLine = splitLines(text)[0];

  if (!frontmatter) {
    return [
      makeFinding({
        category: 'frontmatter',
        rule: 'fm-missing',
        severity: 'error',
        title: 'Missing YAML frontmatter',
        explanation:
          'SKILL.md must begin with a YAML block between two --- lines. Agents read name and description from it to decide when to load the skill.',
        suggestion: 'Add frontmatter with name and description at the top of the file.',
        from: 0,
        to: firstLine.end,
        fix: {
          from: 0,
          to: 0,
          original: '',
          insert: `---\nname: ${folderName}\ndescription: ${DEFAULT_DESCRIPTION}\n---\n\n`,
          label: 'Add frontmatter',
        },
      }),
    ];
  }

  if (!frontmatter.closed) {
    return [
      makeFinding({
        category: 'frontmatter',
        rule: 'fm-unclosed',
        severity: 'error',
        title: 'Frontmatter is not closed',
        explanation: 'The opening --- has no matching closing ---, so the whole file would be read as metadata.',
        suggestion: 'Add a line containing only --- after the last frontmatter field.',
        from: 0,
        to: firstLine.end,
      }),
    ];
  }

  const yamlSource = text.slice(frontmatter.yamlFrom, frontmatter.yamlTo);
  const parsed = parseDocument(yamlSource);
  if (parsed.errors.length > 0) {
    return parsed.errors.slice(0, 3).map((problem) => syntaxFinding(text, frontmatter, problem));
  }

  const data: unknown = parsed.toJS();
  if (!isRecord(data)) {
    return [
      makeFinding({
        category: 'frontmatter',
        rule: 'fm-shape',
        severity: 'error',
        title: 'Frontmatter must be key-value pairs',
        explanation: 'The block between the --- lines must be a mapping such as name: value.',
        suggestion: 'Add name and description fields between the --- lines.',
        from: firstLine.start,
        to: firstLine.end,
      }),
    ];
  }

  const fields = readFieldLines(text, frontmatter);
  const findings: Finding[] = [];
  const insertAt = frontmatter.yamlFrom;

  for (const key of Object.keys(data)) {
    const field = fields.get(key);
    if (KNOWN_FIELDS.has(key) || !field) continue;
    findings.push(
      makeFinding({
        category: 'frontmatter',
        rule: 'fm-unknown-key',
        severity: 'warning',
        title: `Unknown field “${key}”`,
        explanation: 'Skill Studio does not recognise this field, so it is probably ignored or misspelled.',
        suggestion: 'Remove it, or move custom data under metadata.',
        from: field.from,
        to: field.to,
      }),
    );
  }

  const nameField = fields.get('name');
  const name = data.name;
  if (name === undefined || name === null || name === '') {
    findings.push(
      makeFinding({
        category: 'frontmatter',
        rule: 'fm-required',
        severity: 'error',
        title: 'Missing required field “name”',
        explanation: 'Agents identify a skill by its name. Without it the skill cannot be activated reliably.',
        suggestion: `Add name: ${folderName}.`,
        from: firstLine.start,
        to: firstLine.end,
        fix: { from: insertAt, to: insertAt, original: '', insert: `name: ${folderName}\n`, label: 'Add name field' },
      }),
    );
  } else if (typeof name !== 'string') {
    findings.push(
      makeFinding({
        category: 'frontmatter',
        rule: 'fm-type',
        severity: 'error',
        title: 'Field “name” must be text',
        explanation: 'The name is read as a string. Numbers, lists, and mappings are not valid names.',
        suggestion: 'Set name to a lowercase, hyphenated identifier.',
        from: nameField?.from ?? firstLine.start,
        to: nameField?.to ?? firstLine.end,
      }),
    );
  } else if (!NAME_PATTERN.test(name) || name.length > MAX_NAME_LENGTH) {
    const slug = toSkillId(name).slice(0, MAX_NAME_LENGTH);
    findings.push(
      makeFinding({
        category: 'frontmatter',
        rule: 'fm-name-format',
        severity: 'warning',
        title: name.length > MAX_NAME_LENGTH ? `Name is longer than ${MAX_NAME_LENGTH} characters` : 'Name is not in identifier form',
        explanation: `Use lowercase letters, numbers, and single hyphens, up to ${MAX_NAME_LENGTH} characters.`,
        suggestion: slug
          ? `Some agents only load names like “${slug}”. Rename it yourself if you need that; Skill Studio never renames a skill for you.`
          : 'Choose a shorter, lowercase, hyphenated name.',
        from: nameField?.from ?? firstLine.start,
        to: nameField?.to ?? firstLine.end,
      }),
    );
  }

  if (typeof name === 'string' && NAME_PATTERN.test(name) && folderName && name !== folderName) {
    findings.push(
      makeFinding({
        category: 'frontmatter',
        rule: 'fm-name-folder',
        severity: 'warning',
        title: `Name does not match the folder “${folderName}”`,
        explanation: 'The Agent Skills specification expects name to match the skill’s folder. Most agents still load it, but some match skills by folder.',
        suggestion: 'Rename the folder or the name yourself if an agent needs them to match. Skill Studio never renames a skill for you.',
        from: nameField?.from ?? firstLine.start,
        to: nameField?.to ?? firstLine.end,
      }),
    );
  }

  const description = data.description;
  const descriptionField = fields.get('description');
  if (description === undefined || (typeof description === 'string' && description.trim() === '')) {
    findings.push(
      makeFinding({
        category: 'frontmatter',
        rule: 'fm-required',
        severity: 'error',
        title: 'Missing required field “description”',
        explanation: 'The description is what an agent reads to decide whether to load this skill.',
        suggestion: 'Describe what the skill produces and when to use it.',
        from: firstLine.start,
        to: firstLine.end,
        fix: {
          from: insertAt,
          to: insertAt,
          original: '',
          insert: `description: ${DEFAULT_DESCRIPTION}\n`,
          label: 'Add description field',
        },
      }),
    );
  } else if (typeof description !== 'string') {
    findings.push(
      makeFinding({
        category: 'frontmatter',
        rule: 'fm-type',
        severity: 'error',
        title: 'Field “description” must be text',
        explanation: 'The description is read as a string.',
        suggestion: 'Wrap the description in quotes or use a folded block (>).',
        from: descriptionField?.from ?? firstLine.start,
        to: descriptionField?.to ?? firstLine.end,
      }),
    );
  } else if (description.length > MAX_DESCRIPTION_LENGTH) {
    findings.push(
      makeFinding({
        category: 'frontmatter',
        rule: 'fm-description-length',
        severity: 'error',
        title: 'Description is too long',
        explanation: `Descriptions are limited to ${MAX_DESCRIPTION_LENGTH} characters. Agents read this field to decide whether to load the skill.`,
        suggestion: 'Shorten it to the outcome and the trigger.',
        from: descriptionField?.from ?? firstLine.start,
        to: descriptionField?.to ?? firstLine.end,
      }),
    );
  } else if (description.trim().length < MIN_DESCRIPTION_LENGTH) {
    findings.push(
      makeFinding({
        category: 'frontmatter',
        rule: 'fm-weak-description',
        severity: 'warning',
        title: 'Description is very short',
        explanation: 'A short description gives the agent too little information to match requests reliably.',
        suggestion: 'Describe what the skill produces and when to use it.',
        from: descriptionField?.from ?? firstLine.start,
        to: descriptionField?.to ?? firstLine.end,
      }),
    );
  }

  const tools = data['allowed-tools'];
  if (tools !== undefined && typeof tools !== 'string') {
    findings.push(
      makeFinding({
        category: 'frontmatter',
        rule: 'fm-type',
        severity: 'warning',
        title: 'allowed-tools should be one line of text',
        explanation: 'The specification defines allowed-tools as a space-separated string. Some agents ignore a list.',
        suggestion: 'Use allowed-tools: Bash(git:*) Read.',
        from: fields.get('allowed-tools')?.from ?? firstLine.start,
        to: fields.get('allowed-tools')?.to ?? firstLine.end,
      }),
    );
  }

  const metadata = data.metadata;
  if (metadata !== undefined && !isRecord(metadata)) {
    findings.push(
      makeFinding({
        category: 'frontmatter',
        rule: 'fm-type',
        severity: 'warning',
        title: 'metadata should be a mapping',
        explanation: 'Custom metadata is stored as key-value pairs under metadata.',
        suggestion: 'Nest custom values under metadata with key: value lines.',
        from: fields.get('metadata')?.from ?? firstLine.start,
        to: fields.get('metadata')?.to ?? firstLine.end,
      }),
    );
  }

  if (isRecord(metadata) && Object.values(metadata).some((value) => typeof value !== 'string')) {
    findings.push(
      makeFinding({
        category: 'frontmatter',
        rule: 'fm-metadata-values',
        severity: 'warning',
        title: 'metadata values should be text',
        explanation: 'The specification defines metadata as string keys and string values. A value like 1.0 is read as a number.',
        suggestion: 'Quote each value, for example version: "1.0".',
        from: fields.get('metadata')?.from ?? firstLine.start,
        to: fields.get('metadata')?.to ?? firstLine.end,
      }),
    );
  }

  for (const [key, limit] of [['license', undefined], ['compatibility', MAX_COMPATIBILITY_LENGTH]] as const) {
    const value = data[key];
    if (value === undefined) continue;
    const field = fields.get(key);
    const problem =
      typeof value !== 'string' || value.trim() === ''
        ? { title: `${key} should be non-empty text`, suggestion: `Write ${key} as one line of text, or remove it.` }
        : limit !== undefined && value.length > limit
          ? { title: `${key} is longer than ${limit} characters`, suggestion: 'Keep it to the environment requirements, like the tools or network access the skill needs.' }
          : null;
    if (!problem) continue;
    findings.push(
      makeFinding({
        category: 'frontmatter',
        rule: `fm-${key}`,
        severity: 'warning',
        title: problem.title,
        explanation: key === 'compatibility'
          ? 'compatibility lists environment requirements. Most skills do not need it.'
          : 'license names the license or a bundled license file.',
        suggestion: problem.suggestion,
        from: field?.from ?? firstLine.start,
        to: field?.to ?? firstLine.end,
      }),
    );
  }

  return findings;
}
