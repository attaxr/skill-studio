import { ConvexError, v } from 'convex/values';
import type { Doc, Id } from './_generated/dataModel';
import { internal } from './_generated/api';
import { action, internalMutation, internalQuery, mutation, query, type ActionCtx } from './_generated/server';
import { openSecret, sealSecret } from '../lib/security/vault';
import {
  API_KEY_MAX_LENGTH,
  checkBaseUrl,
  isProviderKind,
  LABEL_MAX_LENGTH,
  MODEL_MAX_LENGTH,
  PROVIDER_PRESETS,
  type ProviderKind,
} from '../lib/ai/providers';

const PROBE_TIMEOUT_MS = 10_000;
const ANTHROPIC_VERSION = '2023-06-01';
const MASKED_KEY_HINT_LENGTH = 4;

function toPublicProvider(row: Doc<'aiProviders'>) {
  return {
    id: row._id,
    kind: row.kind,
    label: row.label,
    baseUrl: row.baseUrl,
    model: row.model ?? null,
    keyHint: row.keyHint,
    lastTest: row.lastTest ?? null,
    updatedAt: row.updatedAt,
  };
}

export function pickDefault<T extends { isDefault?: boolean; createdAt: number }>(rows: T[]): T | null {
  const sorted = [...rows].sort((a, b) => a.createdAt - b.createdAt);
  return sorted.find((row) => row.isDefault) ?? sorted[0] ?? null;
}

export const list = query({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query('aiProviders').collect();
    const chosen = pickDefault(rows);
    return rows
      .sort((a, b) => a.createdAt - b.createdAt)
      .map((row) => ({ ...toPublicProvider(row), isDefault: row._id === chosen?._id }));
  },
});

export const setDefault = mutation({
  args: { id: v.id('aiProviders') },
  handler: async (ctx, { id }) => {
    if (!(await ctx.db.get(id))) throw new ConvexError('That provider no longer exists.');
    for (const row of await ctx.db.query('aiProviders').collect()) {
      if (row._id === id ? !row.isDefault : row.isDefault) await ctx.db.patch(row._id, { isDefault: row._id === id });
    }
  },
});

export const readDefaultProvider = internalQuery({
  args: {},
  handler: async (ctx) => pickDefault(await ctx.db.query('aiProviders').collect()),
});

export const readProvider = internalQuery({
  args: { id: v.id('aiProviders') },
  handler: async (ctx, { id }) => ctx.db.get(id),
});

export const writeProvider = internalMutation({
  args: {
    id: v.optional(v.id('aiProviders')),
    kind: v.string(),
    label: v.string(),
    baseUrl: v.string(),
    model: v.optional(v.string()),
    ciphertext: v.string(),
    iv: v.string(),
    keyHint: v.string(),
  },
  handler: async (ctx, { id, ...fields }) => {
    const now = Date.now();
    if (id) {
      await ctx.db.patch(id, { ...fields, updatedAt: now, lastTest: undefined });
      return id;
    }
    return ctx.db.insert('aiProviders', { ...fields, createdAt: now, updatedAt: now });
  },
});

export const recordTest = internalMutation({
  args: { id: v.id('aiProviders'), ok: v.boolean(), message: v.string() },
  handler: async (ctx, { id, ok, message }) => {
    const existing = await ctx.db.get(id);
    if (!existing) return;
    await ctx.db.patch(id, { lastTest: { ok, message, testedAt: Date.now() } });
  },
});

interface ProviderInput {
  kind: string;
  label: string;
  baseUrl: string;
  model?: string;
  apiKey?: string;
}

/** The trimmed settings, or the first error a person needs to fix. */
function checkProviderInput(args: ProviderInput) {
  if (!isProviderKind(args.kind)) throw new ConvexError('Choose a provider from the list.');
  const label = args.label.trim();
  if (!label || label.length > LABEL_MAX_LENGTH) throw new ConvexError(`Enter a name up to ${LABEL_MAX_LENGTH} characters.`);
  const url = checkBaseUrl(args.baseUrl.trim() || PROVIDER_PRESETS[args.kind].baseUrl);
  if (!url.ok) throw new ConvexError(url.message);
  const model = args.model?.trim() ?? '';
  if (model.length > MODEL_MAX_LENGTH) throw new ConvexError(`Model names can be up to ${MODEL_MAX_LENGTH} characters.`);
  if (!model) throw new ConvexError('Enter the model ID the AI features should use.');
  const apiKey = args.apiKey?.trim() ?? '';
  if (apiKey.length > API_KEY_MAX_LENGTH) throw new ConvexError('That API key is too long.');
  return { kind: args.kind, label, baseUrl: url.value, model, apiKey };
}

/** A new key is sealed; an edit that leaves the key empty keeps the one already stored. */
async function storedKey(ctx: ActionCtx, id: Id<'aiProviders'> | undefined, apiKey: string) {
  if (apiKey) {
    const keyHint = apiKey.length > MASKED_KEY_HINT_LENGTH * 2 ? apiKey.slice(-MASKED_KEY_HINT_LENGTH) : '';
    return { ...(await sealSecret(apiKey)), keyHint };
  }
  if (!id) throw new ConvexError('Enter an API key for this provider.');
  const existing = await ctx.runQuery(internal.aiProviders.readProvider, { id });
  if (!existing) throw new ConvexError('That provider no longer exists.');
  return { ciphertext: existing.ciphertext, iv: existing.iv, keyHint: existing.keyHint };
}

export const save = action({
  args: {
    id: v.optional(v.id('aiProviders')),
    kind: v.string(),
    label: v.string(),
    baseUrl: v.string(),
    model: v.optional(v.string()),
    apiKey: v.optional(v.string()),
  },
  handler: async (ctx, args): Promise<Id<'aiProviders'>> => {
    const { apiKey, ...settings } = checkProviderInput(args);
    const key = await storedKey(ctx, args.id, apiKey);
    return ctx.runMutation(internal.aiProviders.writeProvider, { id: args.id, ...settings, ...key });
  },
});

export const remove = mutation({
  args: { id: v.id('aiProviders') },
  handler: async (ctx, { id }) => {
    await ctx.db.delete(id);
  },
});

type ModelList = { ok: true; ids: string[] } | { ok: false; message: string; status?: number };

async function fetchModelIds(kind: string, baseUrl: string, apiKey: string): Promise<ModelList> {
  const preset = PROVIDER_PRESETS[kind as ProviderKind];
  const headers: Record<string, string> =
    preset?.protocol === 'anthropic'
      ? { 'x-api-key': apiKey, 'anthropic-version': ANTHROPIC_VERSION }
      : { authorization: `Bearer ${apiKey}` };

  let response: Response;
  try {
    // Anthropic pages its list at 20 by default.
    response = await fetch(`${baseUrl}/models${preset?.protocol === 'anthropic' ? '?limit=1000' : ''}`, {
      headers,
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
    });
  } catch {
    return { ok: false, message: 'Could not reach the base URL. Check the address and try again.' };
  }

  if (response.status === 401 || response.status === 403) {
    return { ok: false, status: response.status, message: 'The provider rejected this API key.' };
  }
  if (response.status === 404) {
    return { ok: false, status: 404, message: 'This base URL does not list models. Type the model ID instead.' };
  }
  if (!response.ok) return { ok: false, status: response.status, message: `The provider responded with HTTP ${response.status}.` };

  const body = (await response.json().catch(() => null)) as { data?: Array<{ id?: unknown }> } | null;
  const ids = Array.isArray(body?.data)
    ? body.data.map((model) => model.id).filter((id): id is string => typeof id === 'string')
    : [];
  return { ok: true, ids: [...new Set(ids)].sort() };
}

async function probeProvider(
  provider: Doc<'aiProviders'>,
  apiKey: string,
): Promise<{ ok: boolean; message: string }> {
  const list = await fetchModelIds(provider.kind, provider.baseUrl, apiKey);
  if (!list.ok) {
    return list.status === 404
      ? { ok: false, message: 'This base URL does not list models. Check the path; the key is saved but not verified.' }
      : { ok: false, message: list.message };
  }
  const modelIds = list.ids;

  if (provider.model && modelIds.length > 0 && !modelIds.includes(provider.model)) {
    return { ok: true, message: `Connected, but ${provider.model} is not in this provider's model list.` };
  }
  return {
    ok: true,
    message: modelIds.length > 0 ? `Connected. ${modelIds.length} models available.` : 'Connected.',
  };
}

export const test = action({
  args: { id: v.id('aiProviders') },
  handler: async (ctx, { id }) => {
    const provider = await ctx.runQuery(internal.aiProviders.readProvider, { id });
    if (!provider) throw new ConvexError('That provider no longer exists.');
    const apiKey = await openSecret({ ciphertext: provider.ciphertext, iv: provider.iv });
    const result = await probeProvider(provider, apiKey);
    await ctx.runMutation(internal.aiProviders.recordTest, { id, ...result });
    return result;
  },
});

/** Model IDs for the settings form: uses the key being typed, or the saved key when editing. */
export const listModels = action({
  args: { id: v.optional(v.id('aiProviders')), kind: v.string(), baseUrl: v.string(), apiKey: v.optional(v.string()) },
  handler: async (ctx, args): Promise<string[]> => {
    if (!isProviderKind(args.kind)) throw new ConvexError('Choose a provider from the list.');
    const url = checkBaseUrl(args.baseUrl.trim() || PROVIDER_PRESETS[args.kind].baseUrl);
    if (!url.ok) throw new ConvexError(url.message);

    let apiKey = args.apiKey?.trim() ?? '';
    if (apiKey.length > API_KEY_MAX_LENGTH) throw new ConvexError('That API key is too long.');
    if (!apiKey && args.id) {
      const saved = await ctx.runQuery(internal.aiProviders.readProvider, { id: args.id });
      if (saved) apiKey = await openSecret({ ciphertext: saved.ciphertext, iv: saved.iv });
    }
    if (!apiKey) throw new ConvexError('Enter the API key to load the model list.');

    const list = await fetchModelIds(args.kind, url.value, apiKey);
    if (!list.ok) throw new ConvexError(list.message);
    return list.ids;
  },
});
