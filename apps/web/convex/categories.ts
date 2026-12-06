import { ConvexError, v } from 'convex/values';
import type { Id } from './_generated/dataModel';
import { mutation, query, type MutationCtx } from './_generated/server';

const MAX_CATEGORY_NAME = 60;

export function normaliseCategoryName(raw: string): string {
  const name = raw.replace(/\s+/g, ' ').trim().slice(0, MAX_CATEGORY_NAME).trim();
  if (!name) throw new ConvexError('Category names cannot be empty.');
  return name;
}

async function assertNameAvailable(ctx: MutationCtx, name: string, exceptId?: Id<'categories'>) {
  const existing = await ctx.db
    .query('categories')
    .withIndex('by_name', (q) => q.eq('name', name))
    .unique();
  if (existing && existing._id !== exceptId) {
    throw new ConvexError(`A category named "${name}" already exists.`);
  }
}

export async function findOrCreateCategory(ctx: MutationCtx, rawName: string): Promise<Id<'categories'>> {
  const name = normaliseCategoryName(rawName);
  const existing = await ctx.db
    .query('categories')
    .withIndex('by_name', (q) => q.eq('name', name))
    .unique();
  if (existing) return existing._id;

  const last = await ctx.db.query('categories').withIndex('by_order').order('desc').first();
  return ctx.db.insert('categories', { name, order: (last?.order ?? -1) + 1, createdAt: Date.now() });
}

export const list = query({
  args: {},
  handler: async (ctx) => {
    const categories = await ctx.db.query('categories').withIndex('by_order').collect();
    return categories.map((category) => ({ id: category._id, name: category.name, order: category.order }));
  },
});

export const create = mutation({
  args: { name: v.string() },
  handler: async (ctx, { name }) => {
    const clean = normaliseCategoryName(name);
    await assertNameAvailable(ctx, clean);
    return findOrCreateCategory(ctx, clean);
  },
});

export const rename = mutation({
  args: { id: v.id('categories'), name: v.string() },
  handler: async (ctx, { id, name }) => {
    const clean = normaliseCategoryName(name);
    if (!(await ctx.db.get(id))) throw new ConvexError('Category not found.');
    await assertNameAvailable(ctx, clean, id);
    await ctx.db.patch(id, { name: clean });
  },
});

export const reorder = mutation({
  args: { ids: v.array(v.id('categories')) },
  handler: async (ctx, { ids }) => {
    const known = new Set((await ctx.db.query('categories').collect()).map((category) => category._id));
    if (known.size !== ids.length || new Set(ids).size !== ids.length || ids.some((id) => !known.has(id))) {
      throw new ConvexError('The category order must list every category exactly once.');
    }
    for (const [order, id] of ids.entries()) {
      await ctx.db.patch(id, { order });
    }
  },
});

export const remove = mutation({
  args: { id: v.id('categories') },
  handler: async (ctx, { id }) => {
    if (!(await ctx.db.get(id))) throw new ConvexError('Category not found.');
    const members = await ctx.db
      .query('skills')
      .withIndex('by_category', (q) => q.eq('categoryId', id))
      .collect();
    for (const skill of members) {
      await ctx.db.patch(skill._id, { categoryId: undefined });
    }
    await ctx.db.delete(id);
    return { moved: members.length };
  },
});

export const assignSkill = mutation({
  args: { skillId: v.id('skills'), categoryId: v.union(v.id('categories'), v.null()) },
  handler: async (ctx, { skillId, categoryId }) => {
    if (!(await ctx.db.get(skillId))) throw new ConvexError('Skill not found.');
    if (categoryId !== null && !(await ctx.db.get(categoryId))) throw new ConvexError('Category not found.');
    await ctx.db.patch(skillId, { categoryId: categoryId ?? undefined });
  },
});
