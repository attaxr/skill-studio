import { ConvexError, v } from 'convex/values';
import { z } from 'zod';
import type { Doc } from './_generated/dataModel';
import { internal } from './_generated/api';
import { action, type ActionCtx } from './_generated/server';
import { openSecret } from '../lib/security/vault';
import { PROVIDER_PRESETS, type ProviderKind } from '../lib/ai/providers';
import { ASSIST_GUIDANCE, isAssistAction } from '../lib/ai/assist-actions';
import { SKILL_SPEC_RULES } from '../lib/ai/skill-spec';
import { aiFindingKey } from '../lib/analysis/keys';
import { readFrontmatterValue } from '../lib/skills/model';
import { parseSplit } from '../lib/skills/split';
import { checkRewrite, removeDashes } from '../lib/ai/rewrite-check';

const REQUEST_TIMEOUT_MS = 55_000;
const ANTHROPIC_VERSION = '2023-06-01';
const MAX_OUTPUT_TOKENS = 4096;
const MAX_REVIEW_LENGTH = 60_000;
const MAX_SELECTION_LENGTH = 8_000;
const DOCUMENT_CONTEXT_LENGTH = 20_000;
const MAX_FINDINGS = 15;
const MAX_PROMPT_LENGTH = 2_000;
const CURSOR_MARK = '<<<INSERT HERE>>>';
const SPLIT_OUTPUT_TOKENS = 32_000;
const MAX_REWRITE_REVISIONS = 2;
const SPLIT_TIMEOUT_MS = 300_000;

const findingSchema = z.object({
  category: z.enum(['clarity', 'instructions', 'redundancy', 'structure', 'style']),
  severity: z.enum(['error', 'warning', 'suggestion']),
  kind: z.enum(['objective', 'subjective']),
  confidence: z.enum(['high', 'medium', 'low']),
  title: z.string().min(1),
  explanation: z.string(),
  suggestion: z.string(),
  quote: z.string(),
  replacement: z.string(),
});
const reviewSchema = z.object({ findings: z.array(z.unknown()) });

const REVIEW_PROMPT = [
  'You review SKILL.md files. A SKILL.md file is Markdown with YAML frontmatter that an AI agent loads and follows as instructions.',
  'Find problems that would change how well an agent performs the skill: ambiguous instructions (undefined terms, vague criteria),',
  'conflicting requirements, missing trigger conditions or steps, unnecessary or repeated content, poor structure, and generic AI-style writing',
  '(filler, stock phrases, chatty openers, empty transitions).',
  'Rules:',
  '- Report only issues that matter. Do not flag a sentence merely because it is formal or well written.',
  '- Never suggest changing the frontmatter name field. The author chose it and it must stay as written.',
  '- kind is "objective" for verifiable problems (contradictions, missing required information, broken structure) and "subjective" for style or judgment.',
  '- Set confidence honestly. Use "high" only when the problem is clear from the text.',
  '- quote is copied exactly from the document, character for character, at most 300 characters, so it can be located.',
  '- replacement is improved text for the quote, or an empty string when the fix needs a decision from the author.',
  `- Return at most ${MAX_FINDINGS} findings, most important first. Return an empty list when the skill is solid.`,
  'Reply with JSON only, no prose and no code fence, in this shape:',
  '{"findings":[{"category":"clarity|instructions|redundancy|structure|style","severity":"error|warning|suggestion","kind":"objective|subjective","confidence":"high|medium|low","title":"","explanation":"","suggestion":"","quote":"","replacement":""}]}',
].join('\n') + '\n\n' + SKILL_SPEC_RULES;

const ASSIST_PROMPT = [
  'You edit one selected passage of a SKILL.md file. The file contains instructions that an AI agent follows.',
  'Rewrite only the selected passage. Keep its meaning and every instruction and constraint.',
  'Keep identifiers, file paths, commands, code, links, Markdown syntax and the frontmatter name value intact.',
  'Match the document language and tone. Do not add requirements the author did not state.',
  'Return only the replacement text, with no preface, explanation, quotation marks, or code fence.',
].join(' ') + '\n\n' + SKILL_SPEC_RULES;

const COMPOSE_PROMPT = [
  'You write new content into a SKILL.md file. The file contains instructions that an AI agent follows.',
  `The author marks where the new text goes with ${CURSOR_MARK}, or gives a <selection> that the new text replaces.`,
  'Follow the author request. Fit the surrounding structure: use heading levels, list style and tone that match the document.',
  'Write direct instructions in the imperative mood. Do not repeat content the document already has.',
  'Never change the frontmatter name value. Do not add requirements the author did not ask for.',
  'Write plain, direct English: no em or en dashes, no filler or stock phrases, no hedging.',
  'Return only the Markdown to insert, with no preface, explanation, or code fence around it.',
].join(' ') + '\n\n' + SKILL_SPEC_RULES;

const ENHANCE_PROMPT = [
  'You improve a request that an author will send to an AI writer working on a SKILL.md file.',
  'Rewrite the request so it is clear and specific: say what to write, where it belongs, and what format to use.',
  'Use the document to fill in concrete details, such as the section it belongs to or terms the skill already uses.',
  'Keep the author intent. Do not add requirements they did not ask for.',
  'Return only the rewritten request, in at most four sentences, with no preface or quotation marks.',
].join(' ') + '\n\n' + SKILL_SPEC_RULES;

function stripFence(text: string): string {
  return text.trim().replace(/^```[\w-]*\n([\s\S]*?)\n```$/, '$1').trim();
}

function checkPrompt(prompt: string) {
  if (!prompt.trim()) throw new ConvexError('Write what you want first.');
  if (prompt.length > MAX_PROMPT_LENGTH) throw new ConvexError(`Keep the request under ${MAX_PROMPT_LENGTH} characters.`);
}

/** The document around the insertion point, trimmed to the context budget. */
function documentWithCursor(document: string, from: number, to: number): string {
  const marked = from === to ? `${document.slice(0, from)}${CURSOR_MARK}${document.slice(to)}` : document;
  if (marked.length <= DOCUMENT_CONTEXT_LENGTH) return marked;
  const half = DOCUMENT_CONTEXT_LENGTH / 2;
  return marked.slice(Math.max(0, from - half), from + half);
}

async function defaultProvider(ctx: ActionCtx): Promise<Doc<'aiProviders'>> {
  const provider = await ctx.runQuery(internal.aiProviders.readDefaultProvider, {});
  if (!provider) throw new ConvexError('Add an AI provider in Settings to use AI features.');
  if (!provider.model) throw new ConvexError(`Set a model ID for ${provider.label} in Settings.`);
  return provider;
}

async function readError(response: Response): Promise<string> {
  if (response.status === 401 || response.status === 403) return 'The AI provider rejected the API key. Check it in Settings.';
  if (response.status === 404) return 'The AI provider did not recognise the model or base URL. Check them in Settings.';
  if (response.status === 429) return 'The AI provider is rate limiting requests. Wait a moment and try again.';
  return `The AI provider responded with HTTP ${response.status}. Try again.`;
}

async function complete(
  provider: Doc<'aiProviders'>,
  system: string,
  prompt: string,
  { maxTokens = MAX_OUTPUT_TOKENS, timeoutMs = REQUEST_TIMEOUT_MS } = {},
): Promise<string> {
  const apiKey = await openSecret({ ciphertext: provider.ciphertext, iv: provider.iv });
  const protocol = PROVIDER_PRESETS[provider.kind as ProviderKind]?.protocol ?? 'openai';
  const isAnthropic = protocol === 'anthropic';

  let response: Response;
  try {
    response = await fetch(isAnthropic ? `${provider.baseUrl}/messages` : `${provider.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: isAnthropic
        ? { 'content-type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': ANTHROPIC_VERSION }
        : { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
      body: JSON.stringify(
        isAnthropic
          ? { model: provider.model, max_tokens: maxTokens, system, messages: [{ role: 'user', content: prompt }] }
          : {
              model: provider.model,
              max_tokens: maxTokens,
              messages: [
                { role: 'system', content: system },
                { role: 'user', content: prompt },
              ],
            },
      ),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    throw new ConvexError('Could not reach the AI provider. Check the base URL in Settings and try again.');
  }
  if (!response.ok) throw new ConvexError(await readError(response));

  const body = (await response.json().catch(() => null)) as {
    content?: Array<{ type?: string; text?: string }>;
    choices?: Array<{ message?: { content?: string } }>;
  } | null;
  const text = isAnthropic
    ? (body?.content ?? []).filter((part) => part.type === 'text').map((part) => part.text ?? '').join('')
    : (body?.choices?.[0]?.message?.content ?? '');
  if (!text.trim()) throw new ConvexError('The AI provider returned an empty answer. Try again.');
  return text;
}

export function parseFindings(text: string) {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) throw new ConvexError('The AI review came back in an unexpected format. Try again.');
  let raw: unknown;
  try {
    raw = JSON.parse(text.slice(start, end + 1));
  } catch {
    throw new ConvexError('The AI review came back in an unexpected format. Try again.');
  }
  const parsed = reviewSchema.safeParse(raw);
  if (!parsed.success) throw new ConvexError('The AI review came back in an unexpected format. Try again.');
  // Drop malformed items instead of failing the whole review.
  return parsed.data.findings
    .map((item) => findingSchema.safeParse(item))
    .flatMap((result) => (result.success ? [result.data] : []))
    .slice(0, MAX_FINDINGS);
}

export const review = action({
  args: { skillId: v.id('skills'), content: v.string() },
  handler: async (ctx, { skillId, content }) => {
    if (!content.trim()) throw new ConvexError('The skill is empty. Write something to review first.');
    if (content.length > MAX_REVIEW_LENGTH) throw new ConvexError('This skill is too long for one AI review.');
    const provider = await defaultProvider(ctx);
    const findings = parseFindings(await complete(provider, REVIEW_PROMPT, `Review this SKILL.md file.\n\n<skill>\n${content}\n</skill>`));
    await ctx.runMutation(internal.recommendations.storeAiFindings, {
      skillId,
      findings: findings.map((finding) => ({ key: aiFindingKey(finding), finding })),
    });
    return { count: findings.length, provider: provider.label };
  },
});

export const assist = action({
  args: { action: v.string(), selection: v.string(), document: v.string() },
  handler: async (ctx, args) => {
    if (!isAssistAction(args.action)) throw new ConvexError('Choose an editing action.');
    if (!args.selection.trim()) throw new ConvexError('Select some text first.');
    if (args.selection.length > MAX_SELECTION_LENGTH) {
      throw new ConvexError('The selection is too long to edit at once. Select a smaller passage.');
    }
    const provider = await defaultProvider(ctx);
    const text = await complete(
      provider,
      ASSIST_PROMPT,
      [
        `Action: ${ASSIST_GUIDANCE[args.action]}`,
        '<document>',
        args.document.slice(0, DOCUMENT_CONTEXT_LENGTH),
        '</document>',
        '<selection>',
        args.selection,
        '</selection>',
      ].join('\n'),
    );
    const replacement = stripFence(text);
    if (!replacement) throw new ConvexError('The AI edit came back empty. Try again.');
    return { replacement, provider: provider.label };
  },
});

/**
 * Asks the model for text, then runs our own grammar and style rules over it. Their findings go back
 * to the model, which revises up to MAX_REWRITE_REVISIONS times. A dash it keeps is swapped for a comma.
 */
async function writeChecked(
  provider: Doc<'aiProviders'>,
  system: string,
  request: string[],
  clean: (text: string) => string,
  check: (text: string) => string[],
  allowDashes = false,
): Promise<string> {
  let text = '';
  let problems: string[] = [];
  for (let attempt = 0; attempt <= MAX_REWRITE_REVISIONS; attempt++) {
    const feedback = attempt === 0
      ? []
      : [
          '<previous_answer>',
          text,
          '</previous_answer>',
          'The style checker found these problems in your previous answer. Fix all of them and reply in the same format:',
          ...problems.map((problem) => `- ${problem}`),
        ];
    const draft = clean(await complete(provider, system, [...request, ...feedback].join('\n')));
    if (!draft.trim()) break;
    text = draft;
    problems = check(text);
    if (problems.length === 0) break;
  }
  return !allowDashes && /[—–]/.test(text) ? removeDashes(text) : text;
}

export const compose = action({
  args: { prompt: v.string(), document: v.string(), from: v.number(), to: v.number() },
  handler: async (ctx, { prompt, document, from, to }) => {
    checkPrompt(prompt);
    const selection = document.slice(from, to);
    if (selection.length > MAX_SELECTION_LENGTH) throw new ConvexError('The selection is too long. Select a smaller passage.');
    const provider = await defaultProvider(ctx);
    const insert = await writeChecked(
      provider,
      COMPOSE_PROMPT,
      [
        `Request: ${prompt.trim()}`,
        '<document>',
        documentWithCursor(document, from, to),
        '</document>',
        ...(selection ? ['<selection>', selection, '</selection>'] : []),
      ],
      (text) => stripFence(text).replace(CURSOR_MARK, ''),
      (text) => checkRewrite(document, from, to, text, ''),
      /[—–]/.test(selection),
    );
    if (!insert) throw new ConvexError('The AI came back with nothing to add. Try rewording the request.');
    return { insert, provider: provider.label };
  },
});

export const enhancePrompt = action({
  args: { prompt: v.string(), document: v.string() },
  handler: async (ctx, { prompt, document }) => {
    checkPrompt(prompt);
    const provider = await defaultProvider(ctx);
    const text = await complete(
      provider,
      ENHANCE_PROMPT,
      [`Request: ${prompt.trim()}`, '<document>', document.slice(0, DOCUMENT_CONTEXT_LENGTH), '</document>'].join('\n'),
    );
    const enhanced = text.trim().replace(/^["“]|["”]$/g, '').trim();
    if (!enhanced) throw new ConvexError('The AI could not improve that request. Try again.');
    return { prompt: enhanced, provider: provider.label };
  },
});

const SPLIT_PROMPT = [
  'You split a SKILL.md file that is too long into a shorter SKILL.md plus reference files, following the Agent Skills progressive disclosure pattern.',
  'Keep in SKILL.md: the frontmatter exactly as it is, the overview, the core workflow and the rules an agent needs every time.',
  'Move into references/<topic>.md files: detailed reference material, long examples, tables, edge cases and variants an agent only needs sometimes.',
  'For every file you create, add one line to SKILL.md that names the file by its relative path and says when to read it.',
  'Move text as it is. Do not rewrite, summarise or drop any instruction, and do not add new requirements.',
  'Use lowercase hyphenated file names, one level deep under references/. Do not reuse the paths of existing files.',
  'Reply with the files only, each starting with a marker line on its own, and no other text:',
  '=== FILE: SKILL.md ===',
  '<the full new SKILL.md>',
  '=== FILE: references/<topic>.md ===',
  '<the file content>',
].join('\n') + '\n\n' + SKILL_SPEC_RULES;

export const splitSkill = action({
  args: { content: v.string(), existingPaths: v.array(v.string()) },
  handler: async (ctx, { content, existingPaths }) => {
    if (!content.trim()) throw new ConvexError('The skill is empty.');
    if (content.length > MAX_REVIEW_LENGTH) throw new ConvexError('This skill is too long to split in one AI request.');
    const provider = await defaultProvider(ctx);
    const text = await complete(
      provider,
      SPLIT_PROMPT,
      [
        existingPaths.length ? `Existing files: ${existingPaths.join(', ')}` : 'The skill has no other files yet.',
        '<skill>',
        content,
        '</skill>',
      ].join('\n'),
      { maxTokens: SPLIT_OUTPUT_TOKENS, timeoutMs: SPLIT_TIMEOUT_MS },
    );
    const proposal = parseSplit(stripFence(text), readFrontmatterValue(content, 'name'));
    if ('error' in proposal) throw new ConvexError(proposal.error);
    const taken = new Set(existingPaths);
    return { ...proposal, files: proposal.files.filter((file) => !taken.has(file.path)), provider: provider.label };
  },
});

const PASSAGE_START = '<<<PASSAGE>>>';
const PASSAGE_END = '<<<END PASSAGE>>>';

const SUGGEST_FIX_PROMPT = [
  'You fix one issue in a SKILL.md file. The file contains instructions that an AI agent follows.',
  `The passage to fix is marked in the document between ${PASSAGE_START} and ${PASSAGE_END}. Read the whole document for context.`,
  'Rewrite only the marked passage so the issue is resolved. Use the rest of the document to resolve references, like what "it" or "this" means.',
  'Keep the meaning and every instruction and constraint. Keep Markdown syntax such as list markers, identifiers, commands, paths, code and links.',
  'Never change the frontmatter name value. Do not add requirements the author did not state. Change as little as possible.',
  'Write plain, direct English: no em or en dashes, no filler or stock phrases, no hedging.',
  'Return only the replacement for the marked passage, with no markers, preface, explanation, quotation marks or code fence.',
].join(' ') + '\n\n' + SKILL_SPEC_RULES;

export const suggestFix = action({
  args: {
    document: v.string(),
    from: v.number(),
    to: v.number(),
    rule: v.string(),
    title: v.string(),
    explanation: v.string(),
    suggestion: v.string(),
  },
  handler: async (ctx, { document, from, to, rule, title, explanation, suggestion }) => {
    const passage = document.slice(from, to);
    if (!passage.trim()) throw new ConvexError('There is no text to fix here.');
    if (passage.length > MAX_SELECTION_LENGTH) throw new ConvexError('The passage is too long to fix at once.');
    if (document.length > MAX_REVIEW_LENGTH) throw new ConvexError('This skill is too long for one AI request.');
    const provider = await defaultProvider(ctx);
    const request = [
      `Issue: ${title}`,
      `Why it matters: ${explanation}`,
      `How to fix it: ${suggestion}`,
      '<document>',
      `${document.slice(0, from)}${PASSAGE_START}${passage}${PASSAGE_END}${document.slice(to)}`,
      '</document>',
    ];

    const insert = await writeChecked(
      provider,
      SUGGEST_FIX_PROMPT,
      request,
      (text) => stripFence(text).replace(PASSAGE_START, '').replace(PASSAGE_END, ''),
      (text) => checkRewrite(document, from, to, text, rule),
      /[—–]/.test(passage),
    );
    if (!insert.trim()) throw new ConvexError('The AI came back with no rewrite. Try again.');
    if (insert === passage) throw new ConvexError('The AI found nothing to change in this passage.');
    return { insert, provider: provider.label };
  },
});
