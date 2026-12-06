import { v } from 'convex/values';
import { mutation, query } from './_generated/server';

const ANALYSES_KEPT = 20;

export const record = mutation({
  args: {
    skillId: v.id('skills'),
    versionId: v.optional(v.id('skillVersions')),
    overall: v.number(),
    findingCount: v.number(),
    errorCount: v.number(),
    warningCount: v.number(),
    dimensions: v.array(v.object({ id: v.string(), score: v.number() })),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert('analyses', { ...args, createdAt: Date.now() });

    const analyses = await ctx.db
      .query('analyses')
      .withIndex('by_skill', (q) => q.eq('skillId', args.skillId))
      .order('desc')
      .collect();
    for (const stale of analyses.slice(ANALYSES_KEPT)) {
      await ctx.db.delete(stale._id);
    }
  },
});

export const latest = query({
  args: { skillId: v.id('skills') },
  handler: async (ctx, { skillId }) => {
    const analysis = await ctx.db
      .query('analyses')
      .withIndex('by_skill', (q) => q.eq('skillId', skillId))
      .order('desc')
      .first();
    if (!analysis) return null;
    return {
      overall: analysis.overall,
      findingCount: analysis.findingCount,
      errorCount: analysis.errorCount,
      warningCount: analysis.warningCount,
      createdAt: new Date(analysis.createdAt).toISOString(),
    };
  },
});
