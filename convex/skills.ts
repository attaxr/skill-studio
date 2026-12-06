import { ConvexError, v } from 'convex/values';
import type { Doc, Id } from './_generated/dataModel';
import { mutation, query, type MutationCtx, type QueryCtx } from './_generated/server';
import { buildSkillTemplate, deriveSkillName, readFrontmatterValue, toSkillId } from '../lib/skills/model';
import { SAMPLE_SKILLS } from '../lib/skills/samples';
import { checkFilePath, MAX_FILE_CHARS, MAX_FILES_PER_SKILL, type SkillFile } from '../lib/skills/files';

const MAX_CONTENT_LENGTH = 200_000;
const MAX_NAME_LENGTH = 100;
const VERSIONS_KEPT = 50;
const UNTITLED = 'Untitled skill';

function toSummary(skill: Doc<'skills'>, categoryName: string | null) {
  return {
    id: skill._id,
    slug: skill.slug,
    name: skill.name,
    description: skill.description,
    updatedAt: new Date(skill.updatedAt).toISOString(),
    categoryId: skill.categoryId ?? null,
    categoryName,
    importedFrom: skill.importedFrom ?? null,
  };
}

function describeContent(content: string, fallback: string) {
  return {
    name: deriveSkillName(content, fallback),
    description: readFrontmatterValue(content, 'description') ?? '',
  };
}

function assertContentLength(content: string) {
  if (content.length > MAX_CONTENT_LENGTH) {
    throw new ConvexError(`SKILL.md is larger than ${MAX_CONTENT_LENGTH.toLocaleString('en-US')} characters.`);
  }
}

async function uniqueSlug(ctx: MutationCtx, base: string): Promise<string> {
  for (let attempt = 1; ; attempt += 1) {
    const candidate = attempt === 1 ? base : `${base.slice(0, 60)}-${attempt}`;
    const taken = await ctx.db
      .query('skills')
      .withIndex('by_slug', (q) => q.eq('slug', candidate))
      .unique();
    if (!taken) return candidate;
  }
}

async function insertSkill(ctx: MutationCtx, slug: string, content: string): Promise<Id<'skills'>> {
  assertContentLength(content);
  const now = Date.now();
  const skillId = await ctx.db.insert('skills', {
    slug,
    ...describeContent(content, slug),
    content,
    updatedAt: now,
  });
  await ctx.db.insert('skillVersions', { skillId, content, createdAt: now });
  return skillId;
}

async function saveContent(ctx: MutationCtx, skillId: Id<'skills'>, content: string) {
  const skill = await ctx.db.get(skillId);
  if (!skill) throw new ConvexError('Skill not found.');
  assertContentLength(content);
  if (content === skill.content) {
    return { versionId: null, updatedAt: skill.updatedAt };
  }

  const now = Date.now();
  await ctx.db.patch(skillId, { ...describeContent(content, skill.slug), content, updatedAt: now });
  const versionId = await ctx.db.insert('skillVersions', { skillId, content, createdAt: now });

  const versions = await ctx.db
    .query('skillVersions')
    .withIndex('by_skill', (q) => q.eq('skillId', skillId))
    .order('desc')
    .collect();
  for (const stale of versions.slice(VERSIONS_KEPT)) {
    await ctx.db.delete(stale._id);
  }
  return { versionId, updatedAt: now };
}

export const list = query({
  args: {},
  handler: async (ctx) => {
    const skills = await ctx.db.query('skills').withIndex('by_updated').order('desc').collect();
    const categoryNames = new Map(
      (await ctx.db.query('categories').collect()).map((category) => [category._id, category.name]),
    );
    return skills.map((skill) =>
      toSummary(skill, skill.categoryId ? (categoryNames.get(skill.categoryId) ?? null) : null),
    );
  },
});

export const get = query({
  args: { id: v.id('skills') },
  handler: async (ctx, { id }) => {
    const skill = await ctx.db.get(id);
    if (!skill) return null;
    const category = skill.categoryId ? await ctx.db.get(skill.categoryId) : null;
    return {
      ...toSummary(skill, category?.name ?? null),
      content: skill.content,
      aiReviewedAt: skill.aiReviewedAt ?? null,
    };
  },
});

export const versions = query({
  args: { id: v.id('skills') },
  handler: async (ctx, { id }) => {
    const rows = await ctx.db
      .query('skillVersions')
      .withIndex('by_skill', (q) => q.eq('skillId', id))
      .order('desc')
      .take(VERSIONS_KEPT);
    return rows.map((row) => ({
      id: row._id,
      content: row.content,
      createdAt: new Date(row.createdAt).toISOString(),
    }));
  },
});

export const create = mutation({
  args: { name: v.optional(v.string()), content: v.optional(v.string()) },
  handler: async (ctx, { name, content }) => {
    const title =
      content !== undefined
        ? deriveSkillName(content, UNTITLED)
        : (name ?? '').trim().slice(0, MAX_NAME_LENGTH) || UNTITLED;
    const slug = await uniqueSlug(ctx, toSkillId(title) || 'skill');
    const body = content ?? buildSkillTemplate(slug, title);
    return insertSkill(ctx, slug, body);
  },
});

export const save = mutation({
  args: { id: v.id('skills'), content: v.string() },
  handler: async (ctx, { id, content }) => saveContent(ctx, id, content),
});

export const restoreVersion = mutation({
  args: { id: v.id('skills'), versionId: v.id('skillVersions') },
  handler: async (ctx, { id, versionId }) => {
    const version = await ctx.db.get(versionId);
    if (!version || version.skillId !== id) throw new ConvexError('That version does not belong to this skill.');
    return saveContent(ctx, id, version.content);
  },
});

export const remove = mutation({
  args: { id: v.id('skills') },
  handler: async (ctx, { id }) => {
    const skill = await ctx.db.get(id);
    if (!skill) throw new ConvexError('Skill not found.');

    for (const version of await ctx.db
      .query('skillVersions')
      .withIndex('by_skill', (q) => q.eq('skillId', id))
      .collect()) {
      await ctx.db.delete(version._id);
    }
    for (const analysis of await ctx.db
      .query('analyses')
      .withIndex('by_skill', (q) => q.eq('skillId', id))
      .collect()) {
      await ctx.db.delete(analysis._id);
    }
    for (const recommendation of await ctx.db
      .query('recommendations')
      .withIndex('by_skill', (q) => q.eq('skillId', id))
      .collect()) {
      await ctx.db.delete(recommendation._id);
    }
    for (const file of await ctx.db
      .query('skillFiles')
      .withIndex('by_skill', (q) => q.eq('skillId', id))
      .collect()) {
      await ctx.db.delete(file._id);
    }
    await ctx.db.delete(id);
  },
});

export const seedStarters = mutation({
  args: {},
  handler: async (ctx) => {
    const existing = await ctx.db.query('skills').first();
    if (existing) return { added: 0 };
    for (const sample of SAMPLE_SKILLS) {
      await insertSkill(ctx, sample.id, sample.content);
    }
    return { added: SAMPLE_SKILLS.length };
  },
});

/** The skills with these ids, or every skill when no ids are given. */
async function skillsByIds(ctx: QueryCtx, ids: Id<'skills'>[] | undefined) {
  return ids
    ? (await Promise.all(ids.map((id) => ctx.db.get(id)))).filter((skill) => skill !== null)
    : await ctx.db.query('skills').collect();
}

/** What the library's Fix all needs: each skill's text and the rule findings the user dismissed. */
export const fixInputs = query({
  args: { ids: v.optional(v.array(v.id('skills'))) },
  handler: async (ctx, { ids }) => {
    const skills = await skillsByIds(ctx, ids);
    return Promise.all(
      skills.map(async (skill) => {
        const rows = await ctx.db
          .query('recommendations')
          .withIndex('by_skill', (q) => q.eq('skillId', skill._id))
          .collect();
        return {
          id: skill._id,
          slug: skill.slug,
          content: skill.content,
          dismissed: rows.filter((row) => row.status === 'dismissed').map((row) => row.key),
          aiFindings: rows.filter((row) => row.source === 'ai' && row.status === 'open').map((row) => row.finding),
        };
      }),
    );
  },
});

export const exportAll = query({
  args: { ids: v.optional(v.array(v.id('skills'))) },
  handler: async (ctx, { ids }) => {
    const skills = await skillsByIds(ctx, ids);
    const categoryNames = new Map(
      (await ctx.db.query('categories').collect()).map((category) => [category._id, category.name]),
    );
    return Promise.all(
      skills.map(async (skill) => ({
        slug: skill.slug,
        name: skill.name,
        content: skill.content,
        categoryName: skill.categoryId ? (categoryNames.get(skill.categoryId) ?? null) : null,
        updatedAt: new Date(skill.updatedAt).toISOString(),
        files: await filesOf(ctx, skill._id),
      })),
    );
  },
});

export const getBySlug = query({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => {
    const skill = await ctx.db
      .query('skills')
      .withIndex('by_slug', (q) => q.eq('slug', slug))
      .first();
    return skill ? { slug: skill.slug, name: skill.name, content: skill.content, files: await filesOf(ctx, skill._id) } : null;
  },
});

async function filesOf(ctx: QueryCtx, skillId: Id<'skills'>): Promise<SkillFile[]> {
  const rows = await ctx.db
    .query('skillFiles')
    .withIndex('by_skill', (q) => q.eq('skillId', skillId))
    .collect();
  return rows.map((row) => ({ path: row.path, content: row.content })).sort((a, b) => a.path.localeCompare(b.path));
}

export const files = query({
  args: { skillId: v.id('skills') },
  handler: async (ctx, { skillId }) => filesOf(ctx, skillId),
});

/** Creates or replaces each file. Paths must sit under references/, scripts/ or assets/. */
export const saveFiles = mutation({
  args: { skillId: v.id('skills'), files: v.array(v.object({ path: v.string(), content: v.string() })) },
  handler: async (ctx, { skillId, files: incoming }) => {
    if (!(await ctx.db.get(skillId))) throw new ConvexError('Skill not found.');
    const now = Date.now();
    for (const file of incoming) {
      const checked = checkFilePath(file.path);
      if (!checked.ok) throw new ConvexError(`${file.path}: ${checked.message}`);
      if (file.content.length > MAX_FILE_CHARS) throw new ConvexError(`${checked.path} is too large.`);
      const existing = await ctx.db
        .query('skillFiles')
        .withIndex('by_skill_path', (q) => q.eq('skillId', skillId).eq('path', checked.path))
        .unique();
      if (existing) await ctx.db.patch(existing._id, { content: file.content, updatedAt: now });
      else await ctx.db.insert('skillFiles', { skillId, path: checked.path, content: file.content, updatedAt: now });
    }
    const count = (await ctx.db.query('skillFiles').withIndex('by_skill', (q) => q.eq('skillId', skillId)).collect()).length;
    if (count > MAX_FILES_PER_SKILL) throw new ConvexError(`A skill can have up to ${MAX_FILES_PER_SKILL} files.`);
  },
});

export const removeFile = mutation({
  args: { skillId: v.id('skills'), path: v.string() },
  handler: async (ctx, { skillId, path }) => {
    const existing = await ctx.db
      .query('skillFiles')
      .withIndex('by_skill_path', (q) => q.eq('skillId', skillId).eq('path', path))
      .unique();
    if (existing) await ctx.db.delete(existing._id);
  },
});
