import { v } from 'convex/values';
import { internalMutation, type MutationCtx } from './_generated/server';
import type { Id } from './_generated/dataModel';
import { admit as admitCall, CLOSED_CIRCUIT, FAILURE_THRESHOLD, recordOutcome, type CircuitState } from '../lib/ai/resilience';

async function readCircuit(ctx: MutationCtx, providerId: Id<'aiProviders'>) {
  return ctx.db
    .query('aiCircuits')
    .withIndex('by_provider', (q) => q.eq('providerId', providerId))
    .unique();
}

async function writeCircuit(ctx: MutationCtx, providerId: Id<'aiProviders'>, state: CircuitState) {
  const row = await readCircuit(ctx, providerId);
  if (row) await ctx.db.patch(row._id, state);
  else await ctx.db.insert('aiCircuits', { providerId, ...state });
}

const stateOf = (row: CircuitState | null): CircuitState =>
  row ? { failures: row.failures, openUntil: row.openUntil, probeUntil: row.probeUntil } : CLOSED_CIRCUIT;

/** Mutations run serially, so only one caller can claim the half-open probe. */
export const admit = internalMutation({
  args: { providerId: v.id('aiProviders') },
  handler: async (ctx, { providerId }) => {
    const state = stateOf(await readCircuit(ctx, providerId));
    const result = admitCall(state, Date.now());
    if (!result.admitted) return { admitted: false as const, retryInMs: result.retryInMs };
    if (result.next !== state) {
      console.log(`AI circuit for ${providerId}: half-open, probing`);
      await writeCircuit(ctx, providerId, result.next);
    }
    return { admitted: true as const, retryInMs: 0 };
  },
});

export const record = internalMutation({
  args: { providerId: v.id('aiProviders'), ok: v.boolean() },
  handler: async (ctx, { providerId, ok }) => {
    const row = await readCircuit(ctx, providerId);
    const state = stateOf(row);
    if (ok && state.failures === 0) return;
    const next = recordOutcome(state, ok, Date.now());
    if (next.openUntil !== state.openUntil && next.openUntil > 0) console.warn(`AI circuit for ${providerId}: open after ${next.failures} failures`);
    if (ok && state.failures >= FAILURE_THRESHOLD) console.log(`AI circuit for ${providerId}: closed`);
    await writeCircuit(ctx, providerId, next);
  },
});
