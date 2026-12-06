import { v } from 'convex/values';
import { internalMutation, mutation, query } from './_generated/server';

const findingSource = v.union(v.literal('rule'), v.literal('ai'));

export const list = query({
  args: { skillId: v.id('skills') },
  handler: async (ctx, { skillId }) => {
    const rows = await ctx.db
      .query('recommendations')
      .withIndex('by_skill', (q) => q.eq('skillId', skillId))
      .collect();
    return rows.map((row) => ({
      key: row.key,
      source: row.source,
      status: row.status,
      finding: row.finding,
    }));
  },
});

export const storeAiFindings = internalMutation({
  args: {
    skillId: v.id('skills'),
    findings: v.array(v.object({ key: v.string(), finding: v.any() })),
  },
  handler: async (ctx, { skillId, findings }) => {
    const rows = await ctx.db
      .query('recommendations')
      .withIndex('by_skill', (q) => q.eq('skillId', skillId))
      .collect();

    const dismissedKeys = new Set(rows.filter((row) => row.source === 'ai' && row.status === 'dismissed').map((row) => row.key));
    for (const row of rows) {
      if (row.source === 'ai' && row.status === 'open') await ctx.db.delete(row._id);
    }

    const now = Date.now();
    const inserted = new Set<string>();
    for (const { key, finding } of findings) {
      if (inserted.has(key) || dismissedKeys.has(key)) continue;
      inserted.add(key);
      await ctx.db.insert('recommendations', { skillId, key, source: 'ai', status: 'open', finding, updatedAt: now });
    }

    await ctx.db.patch(skillId, { aiReviewedAt: now });
    return { open: inserted.size };
  },
});

export const dismiss = mutation({
  args: { skillId: v.id('skills'), key: v.string(), source: findingSource, finding: v.any() },
  handler: async (ctx, { skillId, key, source, finding }) => {
    const existing = await ctx.db
      .query('recommendations')
      .withIndex('by_skill_key', (q) => q.eq('skillId', skillId).eq('key', key))
      .first();
    const now = Date.now();
    if (existing) {
      await ctx.db.patch(existing._id, { status: 'dismissed', finding, updatedAt: now });
      return;
    }
    await ctx.db.insert('recommendations', { skillId, key, source, status: 'dismissed', finding, updatedAt: now });
  },
});

export const restoreDismissed = mutation({
  args: { skillId: v.id('skills') },
  handler: async (ctx, { skillId }) => {
    const rows = await ctx.db
      .query('recommendations')
      .withIndex('by_skill', (q) => q.eq('skillId', skillId))
      .collect();
    for (const row of rows) {
      if (row.status === 'dismissed') await ctx.db.delete(row._id);
    }
  },
});
