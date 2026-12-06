import { toTitle } from '../skills/model';
import { contentTokens, makeFinding, type DocumentModel } from './document';
import type { Finding } from './types';

const TRIGGER_PATTERN = /\b(?:use (?:this|when)|when (?:the )?(?:user|you|asked|requested|a|an)|trigger|when to use|activat)/i;
const WORKFLOW_PATTERN = /workflow|steps|procedure|instructions|process|how to|guidelines|rules|checklist|method/i;
const MAX_CONFLICTS = 5;
const MAX_BODY_LINES = 500;
const MAX_BODY_TOKENS = 5000;
const QUOTE_LENGTH = 90;

function quote(sentence: string): string {
  return sentence.length > QUOTE_LENGTH ? `${sentence.slice(0, QUOTE_LENGTH)}…` : sentence;
}

export function analyzeStructure(model: DocumentModel): Finding[] {
  const { text, outline, frontmatter, folderName, words, masked, sentences } = model;
  const findings: Finding[] = [];
  const bodyStart = frontmatter?.to ?? 0;
  const canInsertTitle = !frontmatter || frontmatter.closed;

  const body = text.slice(bodyStart);
  const bodyLines = body.split('\n').length;
  const bodyTokens = Math.ceil(body.length / 4);
  if (bodyLines > MAX_BODY_LINES || bodyTokens > MAX_BODY_TOKENS) {
    findings.push(
      makeFinding({
        category: 'structure',
        rule: 'skill-length',
        severity: 'warning',
        title: bodyLines > MAX_BODY_LINES ? `SKILL.md is ${bodyLines} lines long` : `SKILL.md is about ${bodyTokens.toLocaleString('en-US')} tokens`,
        explanation: `Agents load the whole body when the skill activates. The Agent Skills specification recommends under ${MAX_BODY_LINES} lines and ${MAX_BODY_TOKENS.toLocaleString('en-US')} tokens.`,
        suggestion: 'Move detailed reference material into files under references/ and say in SKILL.md when to read each one.',
      }),
    );
  }

  if (!outline.some((heading) => heading.level === 1) && canInsertTitle) {
    const title = toTitle(folderName) || 'Untitled skill';
    findings.push(
      makeFinding({
        category: 'structure',
        rule: 'missing-h1',
        severity: 'suggestion',
        title: 'No top-level heading',
        explanation: 'Without a # heading the skill has no clear title, so the outline has no root.',
        suggestion: 'Add a # heading that names the skill.',
        fix: {
          from: bodyStart,
          to: bodyStart,
          original: '',
          insert: frontmatter ? `\n\n# ${title}` : `# ${title}\n\n`,
          label: 'Add top-level heading',
        },
      }),
    );
  }

  outline.forEach((heading, index) => {
    const previousLevel = index === 0 ? 1 : outline[index - 1].level;
    if (heading.level > previousLevel + 1) {
      findings.push(
        makeFinding({
          category: 'structure',
          rule: 'heading-skip',
          severity: 'warning',
          title: `Heading jumps to H${heading.level}`,
          explanation: `“${heading.title}” follows an H${previousLevel} directly, so the hierarchy skips a level.`,
          suggestion: `Use H${previousLevel + 1} or restructure the parent section.`,
          from: heading.from,
          to: heading.lineEnd,
        }),
      );
    }

    const next = outline[index + 1];
    const hasChildren = next !== undefined && next.level > heading.level;
    const body = masked.slice(heading.bodyFrom, heading.bodyTo).trim();
    if (!hasChildren && body === '') {
      findings.push(
        makeFinding({
          category: 'structure',
          rule: 'empty-section',
          severity: 'warning',
          title: `Empty section “${heading.title}”`,
          explanation: 'The heading has no content, so the agent gets a label without any guidance.',
          suggestion: 'Add the guidance for this section or remove the heading.',
          from: heading.from,
          to: heading.lineEnd,
        }),
      );
    }

    const titleKey = heading.title.toLowerCase();
    if (titleKey && outline.slice(0, index).some((earlier) => earlier.title.toLowerCase() === titleKey)) {
      findings.push(
        makeFinding({
          category: 'structure',
          rule: 'duplicate-heading',
          severity: 'warning',
          title: `Duplicate heading “${heading.title}”`,
          explanation: 'Two sections share a title, so the outline and any links to them become ambiguous.',
          suggestion: 'Rename one section or merge the two.',
          from: heading.from,
          to: heading.lineEnd,
        }),
      );
    }
  });

  if (words > 1500) {
    findings.push(
      makeFinding({
        category: 'structure',
        rule: 'long-document',
        severity: words > 4000 ? 'warning' : 'suggestion',
        title: `Long document (${words.toLocaleString('en-US')} words)`,
        explanation: 'Agents load the whole file when the skill triggers. Long reference material dilutes the instructions that matter.',
        suggestion: 'Move reference detail into separate files and link them from SKILL.md.',
      }),
    );
  }

  const triggerSource = `${frontmatter?.closed ? text.slice(0, frontmatter.to) : ''}\n${outline.map((heading) => heading.title).join('\n')}`;
  if (words > 0 && !TRIGGER_PATTERN.test(triggerSource)) {
    const separator = text.endsWith('\n') ? '\n' : '\n\n';
    findings.push(
      makeFinding({
        category: 'instructions',
        rule: 'missing-trigger',
        severity: 'warning',
        title: 'No trigger conditions',
        explanation: 'Nothing states when the agent should use this skill, so it may never load or may load for the wrong requests.',
        suggestion: 'Describe the requests that should activate the skill in the description or a “When to use” section.',
        fix: {
          from: text.length,
          to: text.length,
          original: '',
          insert: `${separator}## When to use this skill\n\nUse this skill when the request matches the description in the frontmatter.\n`,
          label: 'Add “When to use” section',
        },
      }),
    );
  }

  if (words > 80 && !outline.some((heading) => WORKFLOW_PATTERN.test(heading.title))) {
    findings.push(
      makeFinding({
        category: 'instructions',
        rule: 'missing-workflow',
        severity: 'suggestion',
        title: 'No workflow section',
        explanation: 'Procedural skills are easier to follow when the steps are named and ordered.',
        suggestion: 'Add a “Workflow” or “Procedure” section with ordered steps.',
      }),
    );
  }

  const hasExample = /^\s*(?:```|~~~)/m.test(text) || /^\s*\|.*\|\s*$/m.test(text);
  if (!hasExample && words > 250) {
    findings.push(
      makeFinding({
        category: 'instructions',
        rule: 'no-examples',
        severity: 'suggestion',
        title: 'No concrete examples',
        explanation: 'Input and output examples anchor behaviour more reliably than prose rules alone.',
        suggestion: 'Add one realistic example of input and expected output.',
      }),
    );
  }

  const analysed = sentences.map((sentence) => ({
    sentence,
    tokens: contentTokens(sentence.text),
    positive: /\balways\b/i.test(sentence.text),
    negative: /\b(?:never|do not|don't|must not|should not|avoid)\b/i.test(sentence.text),
  }));
  let conflicts = 0;
  for (const rule of analysed.filter((candidate) => candidate.positive)) {
    for (const opposite of analysed.filter((candidate) => candidate.negative)) {
      if (conflicts >= MAX_CONFLICTS || rule === opposite) continue;
      const shared = [...rule.tokens].filter((token) => opposite.tokens.has(token)).length;
      if (shared < 2) continue;
      conflicts += 1;
      findings.push(
        makeFinding({
          category: 'instructions',
          rule: 'conflict',
          severity: 'warning',
          title: 'Possible conflicting rules',
          explanation: `“${quote(rule.sentence.text)}” conflicts with “${quote(opposite.sentence.text)}”. Both address the same subject.`,
          suggestion: 'Keep one rule, or state the condition under which each applies.',
          from: opposite.sentence.from,
          to: opposite.sentence.to,
        }),
      );
    }
  }

  return findings;
}
