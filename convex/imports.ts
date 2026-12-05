import { ConvexError, v } from 'convex/values';
import { findOrCreateCategory } from './categories';
import { mutation, type MutationCtx } from './_generated/server';
import { IMPORT_BATCH_SIZE, MAX_SKILL_CHARS, type ImportItemResult, type ParsedSkill } from '../lib/skills/import';
import { SKILL_ID_PATTERN } from '../lib/skills/model';

const MAX_NAME_LENGTH = 100;

const importItem = v.object({
  path: v.string(),
  slug: v.string(),
  name: v.string(),
  description: v.string(),
  content: v.string(),
  categoryName: v.string(),
  importedFrom: v.string(),
});

type ImportItem = ParsedSkill & { importedFrom: string };

async function importOne(ctx: MutationCtx, item: ImportItem): Promise<ImportItemResult> {
  const { path, slug } = item;
  if (!SKILL_ID_PATTERN.test(slug)) return { path, status: 'invalid', reason: 'The skill id is not valid.' };
  if (item.content.length > MAX_SKILL_CHARS) return { path, status: 'invalid', reason: 'The file is too large.' };

  const existing = await ctx.db
    .query('skills')
    .withIndex('by_slug', (q) => q.eq('slug', slug))
    .unique();
  if (existing) {
    return { path, status: 'duplicate', reason: `A skill with the id "${slug}" already exists.` };
  }

  const categoryId = await findOrCreateCategory(ctx, item.categoryName);
  const now = Date.now();
  const skillId = await ctx.db.insert('skills', {
    slug,
    name: item.name.slice(0, MAX_NAME_LENGTH),
    description: item.description,
    content: item.content,
    updatedAt: now,
    categoryId,
    importedFrom: item.importedFrom,
  });
  await ctx.db.insert('skillVersions', { skillId, content: item.content, createdAt: now });
  return { path, status: 'created' };
}

export const importSkills = mutation({
  args: { items: v.array(importItem) },
  handler: async (ctx, { items }): Promise<ImportItemResult[]> => {
    if (items.length > IMPORT_BATCH_SIZE) {
      throw new ConvexError(`Import at most ${IMPORT_BATCH_SIZE} skills per batch.`);
    }
    const results: ImportItemResult[] = [];
    for (const item of items) {
      results.push(await importOne(ctx, item));
    }
    return results;
  },
});
