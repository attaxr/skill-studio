import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { McpServer } from '@modelcontextprotocol/server';
import { ConvexError } from 'convex/values';
import { fetchAction, fetchMutation, fetchQuery } from '@/lib/server/convex';
import { revalidateTag } from 'next/cache';
import * as z from 'zod';
import { api } from '@/convex/_generated/api';
import type { Id } from '@/convex/_generated/dataModel';
import { findingKey, type AiFinding } from '@/lib/analysis';
import { ASSIST_ACTIONS } from '@/lib/ai/assist-actions';
import { LIBRARY_TAG, skillTag } from '@/lib/server/library';
import { readSkillGuideFile } from '@/lib/server/skill-guide';
import { fixSkillContent, stopsAi, type AskAiForFixes } from '@/lib/skills/fix-all';
import { batchItems, parseSkillFile, type ImportItemResult, type ParseOutcome } from '@/lib/skills/import';
import { readZipSource } from '@/lib/skills/upload';
import { CATEGORIES, checkGrammar, lintSkill, remainingFindings, summarizeLint } from './lint';
import { REPORT_FORMATS, renderReport, type FixReport, type ReportSkill } from './report';

const MAX_ZIP_BASE64 = 28_000_000;
const AI_CONCURRENCY = 3;
const USAGE_SKILL = path.join(process.cwd(), 'skills/skill-studio-mcp/SKILL.md');

const INSTRUCTIONS = [
  'Skill Studio stores Agent Skills (SKILL.md files) and checks them with its own lint, grammar and style rules.',
  'Typical flow: find_skills, lint_skills, fix_skills (preview with apply=false first when the user is unsure), then build_report.',
  'Before a fix run, ask the user which report format they want (html, json or md) and finish with build_report in that format.',
  'Read the skill-studio://guides/using-skill-studio resource for the full workflow.',
].join(' ');

type Summary = Awaited<ReturnType<typeof listSkills>>[number];
type FixInput = Awaited<ReturnType<typeof loadFixInputs>>[number];

const listSkills = () => fetchQuery(api.skills.list, {});
const loadFixInputs = (ids?: Id<'skills'>[]) => fetchQuery(api.skills.fixInputs, ids ? { ids } : {});

function errorText(error: unknown): string {
  if (error instanceof ConvexError && typeof error.data === 'string') return error.data;
  return error instanceof Error ? error.message : 'Something went wrong.';
}

function ok<T extends Record<string, unknown>>(data: T) {
  return { content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }], structuredContent: data };
}

function fail(message: string) {
  return { content: [{ type: 'text' as const, text: message }], isError: true };
}

/** Runs a tool body and turns any thrown error into a tool error the model can read and recover from. */
function guarded<A>(run: (args: A) => Promise<ReturnType<typeof ok> | ReturnType<typeof fail>>) {
  return async (args: A) => {
    try {
      return await run(args);
    } catch (error) {
      return fail(errorText(error));
    }
  };
}

function changed(skillId?: string) {
  revalidateTag(LIBRARY_TAG, 'max');
  if (skillId) revalidateTag(skillTag(skillId), 'max');
}

async function resolveSlugs(slugs: readonly string[] | undefined): Promise<Summary[]> {
  const all = await listSkills();
  if (!slugs?.length) return all;
  const bySlug = new Map(all.map((skill) => [skill.slug, skill]));
  const missing = slugs.filter((slug) => !bySlug.has(slug));
  if (missing.length > 0) throw new Error(`No skill with the id ${missing.map((slug) => `"${slug}"`).join(', ')}. Call find_skills to list ids.`);
  return slugs.map((slug) => bySlug.get(slug)!);
}

async function resolveSlug(slug: string): Promise<Summary> {
  return (await resolveSlugs([slug]))[0];
}

async function pool<T, R>(items: readonly T[], size: number, run: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await run(items[index]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, worker));
  return results;
}

const slugsInput = z
  .array(z.string().min(1))
  .max(500)
  .optional()
  .describe('Skill ids (slugs) from find_skills. Omit to use every skill in the library.');
const formatInput = z.enum(REPORT_FORMATS).describe('html (a standalone page), json or md');

const reportSkillInput = z.object({
  slug: z.string(),
  status: z.enum(['fixed', 'unchanged', 'preview', 'failed']),
  before: z.number(),
  after: z.number(),
  scores: z.array(z.object({ label: z.string(), score: z.number() })),
  fixes: z.array(z.object({ issue: z.string(), source: z.enum(['rule', 'ai']), original: z.string(), insert: z.string() })),
  remaining: z.array(
    z.object({ severity: z.enum(['error', 'warning', 'suggestion']), title: z.string(), rule: z.string(), excerpt: z.string().optional() }),
  ),
  note: z.string().optional(),
});

export function createSkillStudioServer(): McpServer {
  const server = new McpServer({ name: 'skill-studio', version: '1.0.0' }, { instructions: INSTRUCTIONS });

  server.registerTool(
    'find_skills',
    {
      title: 'Find skills',
      description:
        'List the skills in the library, or search them by id, name, description or category. Use first to get the ids other tools take. Set with_scores to rank skills by quality.',
      inputSchema: z.object({
        query: z.string().optional().describe('Case-insensitive text to match in the id, name, description or category'),
        category: z.string().optional().describe('Exact category name'),
        with_scores: z.boolean().default(false).describe('Also return each skill’s overall score and open finding count'),
        limit: z.number().int().min(1).max(500).default(100),
      }),
      annotations: { readOnlyHint: true },
    },
    guarded(async ({ query, category, with_scores, limit }) => {
      const needle = query?.toLowerCase();
      const skills = (await listSkills())
        .filter((skill) => !category || skill.categoryName === category)
        .filter(
          (skill) =>
            !needle ||
            [skill.slug, skill.name, skill.description, skill.categoryName ?? ''].some((field) => field.toLowerCase().includes(needle)),
        )
        .slice(0, limit);
      const scores = new Map<string, { overall: number; open: number }>();
      if (with_scores && skills.length > 0) {
        for (const input of await loadFixInputs(skills.map((skill) => skill.id))) {
          const report = lintSkill(input.content, input.slug, new Set(input.dismissed), input.aiFindings as AiFinding[]);
          scores.set(input.slug, { overall: report.overall, open: report.findings.length });
        }
      }
      return ok({
        count: skills.length,
        skills: skills.map((skill) => ({
          slug: skill.slug,
          name: skill.name,
          description: skill.description,
          category: skill.categoryName,
          updatedAt: skill.updatedAt,
          ...(scores.get(skill.slug) ?? {}),
        })),
      });
    }),
  );

  server.registerTool(
    'read_skill',
    {
      title: 'Read a skill',
      description: 'Get one skill’s SKILL.md, its bundled files (references/, scripts/, assets/) and optionally its saved versions.',
      inputSchema: z.object({
        slug: z.string(),
        include_files: z.boolean().default(true).describe('Include the bundled files’ content'),
        include_versions: z.boolean().default(false).describe('List saved versions, newest first, for restore_skill_version'),
      }),
      annotations: { readOnlyHint: true },
    },
    guarded(async ({ slug, include_files, include_versions }) => {
      const summary = await resolveSlug(slug);
      const skill = await fetchQuery(api.skills.getBySlug, { slug });
      if (!skill) return fail(`No skill with the id "${slug}".`);
      const versions = include_versions ? await fetchQuery(api.skills.versions, { id: summary.id }) : [];
      return ok({
        slug: skill.slug,
        name: skill.name,
        category: summary.categoryName,
        updatedAt: summary.updatedAt,
        content: skill.content,
        files: include_files ? skill.files : skill.files.map((file) => ({ path: file.path, characters: file.content.length })),
        ...(include_versions
          ? { versions: versions.map((version) => ({ id: version.id, createdAt: version.createdAt, characters: version.content.length })) }
          : {}),
      });
    }),
  );

  server.registerTool(
    'lint_skills',
    {
      title: 'Lint skills',
      description:
        'Score one or many skills with Skill Studio’s rules: frontmatter and spec limits, grammar, readability, wording, AI-sounding phrasing, structure and overlap. Returns the overall score, a score per dimension and each open finding with whether a built-in fix exists. Pass content instead of slugs to lint SKILL.md text that is not saved. Set ai_review to add your AI provider’s review findings first (slower, one request per skill).',
      inputSchema: z.object({
        slugs: slugsInput,
        content: z.string().max(200_000).optional().describe('SKILL.md text to lint instead of saved skills'),
        categories: z.array(z.enum(CATEGORIES)).optional().describe('Only these finding categories'),
        min_severity: z.enum(['error', 'warning', 'suggestion']).optional().describe('error returns only errors; warning returns errors and warnings'),
        kind: z.enum(['objective', 'subjective']).optional().describe('objective: rule breaks; subjective: style judgements'),
        ai_review: z.boolean().default(false),
        max_findings: z.number().int().min(0).max(500).default(50).describe('Per skill'),
      }),
      annotations: { readOnlyHint: false, idempotentHint: true },
    },
    guarded(async ({ slugs, content, categories, min_severity, kind, ai_review, max_findings }) => {
      const filter = { categories, minSeverity: min_severity, kind, maxFindings: max_findings };
      if (content !== undefined) return ok({ skills: [{ slug: null, ...summarizeLint(lintSkill(content, 'skill'), filter) }] });

      const targets = await resolveSlugs(slugs);
      let aiNote: string | undefined;
      if (ai_review) {
        for (const skill of await loadFixInputs(targets.map((target) => target.id))) {
          if (aiNote) break;
          try {
            await fetchAction(api.ai.review, { skillId: skill.id, content: skill.content });
          } catch (error) {
            const message = errorText(error);
            if (stopsAi(message)) aiNote = `AI review stopped: ${message}`;
          }
        }
      }
      const inputs = await loadFixInputs(targets.map((target) => target.id));
      return ok({
        ...(aiNote ? { note: aiNote } : {}),
        skills: inputs.map((input) => ({
          slug: input.slug,
          ...summarizeLint(lintSkill(input.content, input.slug, new Set(input.dismissed), input.aiFindings as AiFinding[]), filter),
        })),
      });
    }),
  );

  server.registerTool(
    'check_grammar',
    {
      title: 'Check grammar and style',
      description:
        'Run Skill Studio’s grammar, readability, wording and AI-phrasing rules on any prose, such as a skill description, a paragraph or a draft. Returns each finding with its suggested replacement and the text with every safe fix applied. Use lint_skills for a whole SKILL.md.',
      inputSchema: z.object({
        text: z.string().min(1).max(200_000),
        max_findings: z.number().int().min(0).max(500).default(50),
      }),
      annotations: { readOnlyHint: true },
    },
    guarded(async ({ text, max_findings }) => ok(checkGrammar(text, max_findings))),
  );

  server.registerTool(
    'fix_skills',
    {
      title: 'Fix skills',
      description:
        'Bulk Fix all for one or many skills, the same as the library’s Fix all button: every built-in rule fix, then (with ai) your AI provider fixes what the rules cannot, keeping only edits that pass the same checks. Skill names, quoted examples and dismissed findings are left alone. apply=false previews without saving. Each saved change is a new version, so restore_skill_version undoes it. Returns a per-skill result to pass to build_report; set report_format to get the report in the same call.',
      inputSchema: z.object({
        slugs: slugsInput,
        apply: z.boolean().default(true).describe('false: preview the changes without saving'),
        ai: z.boolean().default(true).describe('false: built-in rule fixes only, no AI requests'),
        report_format: formatInput.optional(),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
    },
    guarded(async ({ slugs, apply, ai, report_format }) => {
      const targets = await resolveSlugs(slugs);
      const inputs = await loadFixInputs(targets.map((target) => target.id));
      let aiStopped: string | null = null;

      const fixOne = async (input: FixInput): Promise<ReportSkill> => {
        const dismissed = new Set(input.dismissed);
        const aiFindings = input.aiFindings as AiFinding[];
        const before = lintSkill(input.content, input.slug, dismissed, aiFindings);
        try {
          const askAi: AskAiForFixes | undefined =
            ai && !aiStopped ? async (document, problems) => (await fetchAction(api.ai.fixSkill, { document, problems })).changes : undefined;
          const result = await fixSkillContent({ content: input.content, slug: input.slug, dismissed, aiFindings }, askAi);
          let note: string | undefined;
          if (result.aiError !== undefined) {
            const message = errorText(result.aiError);
            if (stopsAi(message)) aiStopped ??= message;
            note = `AI skipped: ${message}`;
          } else if (ai && !askAi) {
            note = 'Built-in fixes only, because the AI stopped.';
          }
          const after = lintSkill(result.content, input.slug, dismissed, aiFindings);
          if (apply && result.content !== input.content) {
            await fetchMutation(api.skills.save, { id: input.id, content: result.content });
            changed(input.id);
          }
          return {
            slug: input.slug,
            status: result.fixes.length === 0 ? 'unchanged' : apply ? 'fixed' : 'preview',
            before: before.overall,
            after: after.overall,
            scores: after.scores.map(({ label, score }) => ({ label, score })),
            fixes: result.fixes.map(({ issue, source, original, insert }) => ({ issue, source, original, insert })),
            remaining: remainingFindings(after),
            ...(note ? { note } : {}),
          };
        } catch (error) {
          return {
            slug: input.slug,
            status: 'failed',
            before: before.overall,
            after: before.overall,
            scores: before.scores.map(({ label, score }) => ({ label, score })),
            fixes: [],
            remaining: remainingFindings(before),
            note: errorText(error),
          };
        }
      };

      // One skill first, so a missing provider stops the AI before the others start, as in the app.
      const [first, ...rest] = inputs;
      const skills = first ? [await fixOne(first), ...(await pool(rest, AI_CONCURRENCY, fixOne))] : [];
      const report: FixReport = { title: 'Skill fix report', generatedAt: new Date().toISOString(), applied: apply, ai, skills };
      return ok({
        applied: apply,
        ai,
        generatedAt: report.generatedAt,
        ...(aiStopped ? { note: `AI stopped: ${aiStopped}` } : {}),
        skills,
        ...(report_format ? { report: { format: report_format, content: renderReport(report, report_format) } } : {}),
      });
    }),
  );

  server.registerTool(
    'build_report',
    {
      title: 'Build a fix report',
      description:
        'Render the final report of a fix run as html (a standalone page), json or md. Pass the skills arrays from one or more fix_skills calls, concatenated. Ask the user which format they want first, then save the returned content to a file such as skill-fix-report.html.',
      inputSchema: z.object({
        skills: z.array(reportSkillInput).min(1),
        format: formatInput,
        title: z.string().max(120).default('Skill fix report'),
        applied: z.boolean().default(true).describe('false when the run was a preview'),
        ai: z.boolean().default(true).describe('false when the run used rule fixes only'),
      }),
      annotations: { readOnlyHint: true },
    },
    guarded(async ({ skills, format, title, applied, ai }) => {
      const content = renderReport({ title, generatedAt: new Date().toISOString(), applied, ai, skills }, format);
      return ok({ format, fileName: `skill-fix-report.${format}`, content });
    }),
  );

  server.registerTool(
    'rewrite_passage',
    {
      title: 'Rewrite a passage',
      description:
        'Ask your AI provider to improve, clarify, shorten, expand or rewrite one passage of a skill, with the whole skill as context. The quote must appear exactly once in SKILL.md. apply=false returns the rewrite without saving.',
      inputSchema: z.object({
        slug: z.string(),
        quote: z.string().min(1).max(4_000).describe('The exact text to rewrite, copied from SKILL.md'),
        action: z.enum(ASSIST_ACTIONS),
        apply: z.boolean().default(false),
      }),
      annotations: { readOnlyHint: false, openWorldHint: true },
    },
    guarded(async ({ slug, quote, action, apply }) => {
      const summary = await resolveSlug(slug);
      const skill = await fetchQuery(api.skills.get, { id: summary.id });
      if (!skill) return fail(`No skill with the id "${slug}".`);
      const at = skill.content.indexOf(quote);
      if (at < 0) return fail('The quote is not in SKILL.md. Copy it exactly from read_skill.');
      if (skill.content.indexOf(quote, at + 1) >= 0) return fail('The quote appears more than once. Quote a longer passage.');
      const { replacement } = await fetchAction(api.ai.assist, { action, selection: quote, document: skill.content });
      if (apply) {
        await fetchMutation(api.skills.save, { id: summary.id, content: skill.content.slice(0, at) + replacement + skill.content.slice(at + quote.length) });
        changed(summary.id);
      }
      return ok({ slug, applied: apply, original: quote, replacement, issues: checkGrammar(replacement, 10).findings });
    }),
  );

  server.registerTool(
    'split_skill',
    {
      title: 'Split a long skill',
      description:
        'Move long sections of a SKILL.md into references/ files that the skill links to, which fixes the skill-length findings. apply=false returns the proposal without saving.',
      inputSchema: z.object({ slug: z.string(), apply: z.boolean().default(false) }),
      annotations: { readOnlyHint: false, openWorldHint: true },
    },
    guarded(async ({ slug, apply }) => {
      const summary = await resolveSlug(slug);
      const skill = await fetchQuery(api.skills.getBySlug, { slug });
      if (!skill) return fail(`No skill with the id "${slug}".`);
      const proposal = await fetchAction(api.ai.splitSkill, {
        content: skill.content,
        existingPaths: skill.files.map((file) => file.path),
      });
      if (apply) {
        if (proposal.files.length > 0) await fetchMutation(api.skills.saveFiles, { skillId: summary.id, files: proposal.files });
        await fetchMutation(api.skills.save, { id: summary.id, content: proposal.skill });
        changed(summary.id);
      }
      return ok({ slug, applied: apply, skill: proposal.skill, files: proposal.files });
    }),
  );

  server.registerTool(
    'dismiss_finding',
    {
      title: 'Dismiss a finding',
      description:
        'Mark a lint finding as a false positive so lint_skills and fix_skills skip it, the same as Dismiss in the editor. Use the key from lint_skills. restore_all brings back every dismissed finding for the skill.',
      inputSchema: z.object({
        slug: z.string(),
        key: z.string().optional().describe('The finding key from lint_skills'),
        restore_all: z.boolean().default(false),
      }),
      annotations: { readOnlyHint: false, idempotentHint: true },
    },
    guarded(async ({ slug, key, restore_all }) => {
      const summary = await resolveSlug(slug);
      if (restore_all) {
        await fetchMutation(api.recommendations.restoreDismissed, { skillId: summary.id });
        return ok({ slug, restored: true });
      }
      if (!key) return fail('Pass a finding key from lint_skills, or restore_all.');
      const [input] = await loadFixInputs([summary.id]);
      const report = lintSkill(input.content, input.slug, new Set(input.dismissed), input.aiFindings as AiFinding[]);
      const finding = report.findings.find((candidate) => findingKey(candidate) === key);
      if (!finding) return fail('No open finding has that key. Run lint_skills again: keys change when the text changes.');
      await fetchMutation(api.recommendations.dismiss, { skillId: summary.id, key, source: finding.source ?? 'rule', finding });
      return ok({ slug, dismissed: key });
    }),
  );

  server.registerTool(
    'write_skill',
    {
      title: 'Create or update a skill',
      description:
        'Create a skill from SKILL.md text, or replace an existing skill’s SKILL.md (saved as a new version). Pass expected_updated_at from read_skill to refuse the write when someone changed the skill since you read it. Returns the new score so you can lint and fix next.',
      inputSchema: z.object({
        slug: z.string().optional().describe('Omit to create a new skill; its id comes from the frontmatter name'),
        content: z.string().min(1).max(200_000),
        expected_updated_at: z.string().optional(),
      }),
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    guarded(async ({ slug, content, expected_updated_at }) => {
      if (!slug) {
        const created = await fetchMutation(api.skills.create, { content });
        changed();
        const skill = await fetchQuery(api.skills.get, { id: created });
        return ok({ created: true, slug: skill?.slug ?? null, score: lintSkill(content, skill?.slug ?? 'skill').overall });
      }
      const summary = await resolveSlug(slug);
      // shortcut: read-then-write is not atomic; move the check into skills.save if several agents edit at once.
      if (expected_updated_at && summary.updatedAt !== expected_updated_at) {
        return fail(`The skill changed at ${summary.updatedAt}, after you read it. Read it again and reapply your edit.`);
      }
      const saved = await fetchMutation(api.skills.save, { id: summary.id, content });
      changed(summary.id);
      return ok({ created: false, slug, versionId: saved.versionId, score: lintSkill(content, slug).overall });
    }),
  );

  server.registerTool(
    'write_skill_file',
    {
      title: 'Write or delete a bundled file',
      description: 'Create, replace or delete one bundled file of a skill. Paths must sit under references/, scripts/ or assets/.',
      inputSchema: z.object({
        slug: z.string(),
        path: z.string().min(1).describe('Like references/api.md'),
        content: z.string().max(200_000).optional().describe('Omit with delete=true'),
        delete: z.boolean().default(false),
      }),
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    guarded(async ({ slug, path: filePath, content, delete: remove }) => {
      const summary = await resolveSlug(slug);
      if (remove) await fetchMutation(api.skills.removeFile, { skillId: summary.id, path: filePath });
      else if (content === undefined) return fail('Pass content, or delete=true.');
      else await fetchMutation(api.skills.saveFiles, { skillId: summary.id, files: [{ path: filePath, content }] });
      changed(summary.id);
      return ok({ slug, path: filePath, deleted: remove });
    }),
  );

  server.registerTool(
    'import_skills',
    {
      title: 'Import skills',
      description:
        'Add skills to the library from SKILL.md files (path and text, like my-skill/SKILL.md), a base64 ZIP archive, or a GitHub repository (owner/name, needs GitHub connected in Settings). Skills whose id already exists are reported as duplicates and left alone.',
      inputSchema: z.object({
        files: z.array(z.object({ path: z.string(), content: z.string().max(200_000) })).max(300).optional(),
        zip_base64: z.string().max(MAX_ZIP_BASE64).optional(),
        repository: z.string().regex(/^[\w.-]+\/[\w.-]+$/).optional().describe('owner/name'),
      }),
      annotations: { readOnlyHint: false, openWorldHint: true },
    },
    guarded(async ({ files, zip_base64, repository }) => {
      if ([files, zip_base64, repository].filter((source) => source !== undefined).length !== 1) {
        return fail('Pass exactly one of files, zip_base64 or repository.');
      }
      if (repository) {
        const [owner, name] = repository.split('/');
        const result = await fetchAction(api.github.importRepository, { owner, name });
        changed();
        return ok(result);
      }
      let outcomes: ParseOutcome[];
      let warnings: string[] = [];
      let origin: string;
      if (zip_base64) {
        const source = await readZipSource(new File([Buffer.from(zip_base64, 'base64')], 'skills.zip'));
        outcomes = source.outcomes;
        warnings = source.warnings;
        origin = `zip:${source.rootName}`;
      } else {
        outcomes = files!.map((file) => parseSkillFile(file.path, file.content, 'imported-skills'));
        origin = 'mcp';
      }
      const results: ImportItemResult[] = [];
      const items = [];
      for (const outcome of outcomes) {
        if (outcome.ok) items.push({ ...outcome.skill, importedFrom: `${origin}:${outcome.skill.path}` });
        else results.push({ path: outcome.path, status: 'invalid', reason: outcome.reason });
      }
      for (const batch of batchItems(items)) results.push(...(await fetchMutation(api.imports.importSkills, { items: batch })));
      changed();
      return ok({ warnings, created: results.filter((result) => result.status === 'created').length, results });
    }),
  );

  server.registerTool(
    'export_skills',
    {
      title: 'Export skills',
      description: 'Get skills with their SKILL.md and bundled files, ready to write to a skills folder.',
      inputSchema: z.object({ slugs: slugsInput }),
      annotations: { readOnlyHint: true },
    },
    guarded(async ({ slugs }) => {
      const ids = slugs?.length ? (await resolveSlugs(slugs)).map((skill) => skill.id) : undefined;
      const skills = await fetchQuery(api.skills.exportAll, ids ? { ids } : {});
      return ok({
        count: skills.length,
        skills: skills.map((skill) => ({
          slug: skill.slug,
          category: skill.categoryName,
          files: [{ path: `${skill.slug}/SKILL.md`, content: skill.content }, ...skill.files.map((file) => ({ path: `${skill.slug}/${file.path}`, content: file.content }))],
        })),
      });
    }),
  );

  server.registerTool(
    'restore_skill_version',
    {
      title: 'Restore a skill version',
      description: 'Replace a skill’s SKILL.md with an earlier saved version, for example to undo a fix run. Get version ids from read_skill with include_versions. The current text stays in the history.',
      inputSchema: z.object({ slug: z.string(), version_id: z.string() }),
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    guarded(async ({ slug, version_id }) => {
      const summary = await resolveSlug(slug);
      await fetchMutation(api.skills.restoreVersion, { id: summary.id, versionId: version_id as Id<'skillVersions'> });
      changed(summary.id);
      return ok({ slug, restored: version_id });
    }),
  );

  server.registerResource(
    'agent-skills-authoring',
    'skill-studio://guides/agent-skills-authoring',
    { title: 'Agent Skills authoring guide', description: 'The specification limits and writing rules every skill should meet', mimeType: 'text/markdown' },
    async (uri) => ({ contents: [{ uri: uri.href, mimeType: 'text/markdown', text: await readSkillGuideFile('SKILL.md') }] }),
  );

  server.registerResource(
    'using-skill-studio',
    'skill-studio://guides/using-skill-studio',
    { title: 'Using the Skill Studio tools', description: 'The lint, fix and report workflow for these tools', mimeType: 'text/markdown' },
    async (uri) => ({ contents: [{ uri: uri.href, mimeType: 'text/markdown', text: await readFile(USAGE_SKILL, 'utf8') }] }),
  );

  server.registerPrompt(
    'write-a-skill',
    {
      title: 'Write a skill',
      description: 'Draft a new Agent Skill, save it, then lint and fix it until it scores well',
      argsSchema: z.object({ task: z.string().describe('What the skill should teach an agent to do') }),
    },
    ({ task }) => ({
      messages: [
        {
          role: 'user' as const,
          content: {
            type: 'text' as const,
            text: [
              `Write an Agent Skill that teaches an agent to: ${task}`,
              'Read the skill-studio://guides/agent-skills-authoring resource first and follow its rules.',
              'Save the draft with write_skill, then run lint_skills on it. Fix what it reports with fix_skills or by editing and saving again, until no errors remain.',
              'Ask me which report format I want (html, json or md) and finish with build_report in that format.',
            ].join('\n'),
          },
        },
      ],
    }),
  );

  return server;
}

