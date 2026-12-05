import { ConvexError, v } from 'convex/values';
import { api, internal } from './_generated/api';
import { action, internalMutation, internalQuery, mutation, query, type ActionCtx } from './_generated/server';
import {
  decodeBase64Utf8,
  GITHUB_NAME_PATTERN,
  githubGet,
  toRepository,
  type GitHubRepoResponse,
} from '../lib/github/api';
import { openSecret, sealSecret } from '../lib/security/vault';
import {
  batchItems,
  chunked,
  isSkillFilePath,
  MAX_IMPORT_FILES,
  parseSkillFile,
  type ImportItemResult,
  type ParseOutcome,
} from '../lib/skills/import';

const TOKEN_PATTERN = /^[A-Za-z0-9_]{20,255}$/;
const REPOSITORY_PAGE_SIZE = 100;
const MAX_REPOSITORY_PAGES = 5;
const BLOB_CONCURRENCY = 6;

interface TreeEntry {
  path: string;
  type: string;
  sha: string;
}

export const status = query({
  args: {},
  handler: async (ctx) => {
    const connection = await ctx.db.query('githubConnections').first();
    return connection
      ? { connected: true, login: connection.login, connectedAt: new Date(connection.connectedAt).toISOString() }
      : { connected: false, login: null, connectedAt: null };
  },
});

export const readConnection = internalQuery({
  args: {},
  handler: async (ctx) => ctx.db.query('githubConnections').first(),
});

export const saveConnection = internalMutation({
  args: { login: v.string(), ciphertext: v.string(), iv: v.string() },
  handler: async (ctx, { login, ciphertext, iv }) => {
    for (const existing of await ctx.db.query('githubConnections').collect()) {
      await ctx.db.delete(existing._id);
    }
    await ctx.db.insert('githubConnections', { login, ciphertext, iv, connectedAt: Date.now() });
  },
});

export const disconnect = mutation({
  args: {},
  handler: async (ctx) => {
    for (const existing of await ctx.db.query('githubConnections').collect()) {
      await ctx.db.delete(existing._id);
    }
  },
});

async function requireToken(ctx: ActionCtx): Promise<string> {
  const connection = await ctx.runQuery(internal.github.readConnection, {});
  if (!connection) throw new ConvexError('Connect GitHub before browsing or importing repositories.');
  return openSecret(connection);
}

export const connect = action({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const trimmed = token.trim();
    if (!TOKEN_PATTERN.test(trimmed)) {
      throw new ConvexError('That does not look like a GitHub token. Paste the full token and try again.');
    }
    const user = await githubGet<{ login: string }>(trimmed, '/user');
    const sealed = await sealSecret(trimmed);
    await ctx.runMutation(internal.github.saveConnection, { login: user.login, ...sealed });
    return { login: user.login };
  },
});

export const listRepositories = action({
  args: {},
  handler: async (ctx) => {
    const token = await requireToken(ctx);
    const repositories = [];
    for (let page = 1; page <= MAX_REPOSITORY_PAGES; page += 1) {
      const batch = await githubGet<GitHubRepoResponse[]>(
        token,
        `/user/repos?per_page=${REPOSITORY_PAGE_SIZE}&sort=updated&page=${page}&affiliation=owner,collaborator,organization_member`,
      );
      repositories.push(...batch.map(toRepository));
      if (batch.length < REPOSITORY_PAGE_SIZE) break;
    }
    return repositories;
  },
});

async function readSkillBlob(
  token: string,
  owner: string,
  name: string,
  entry: TreeEntry,
): Promise<ParseOutcome> {
  const blob = await githubGet<{ content: string; encoding: string }>(
    token,
    `/repos/${owner}/${name}/git/blobs/${entry.sha}`,
  );
  let text: string;
  try {
    text = decodeBase64Utf8(blob.content);
  } catch {
    return { ok: false, path: entry.path, reason: 'The file is not valid UTF-8 text.' };
  }
  return parseSkillFile(entry.path, text, name);
}

export const importRepository = action({
  args: { owner: v.string(), name: v.string() },
  handler: async (ctx, { owner, name }) => {
    if (!GITHUB_NAME_PATTERN.test(owner) || !GITHUB_NAME_PATTERN.test(name)) {
      throw new ConvexError('That repository name is not valid.');
    }
    const token = await requireToken(ctx);
    const repo = await githubGet<GitHubRepoResponse>(token, `/repos/${owner}/${name}`);
    const branch = repo.default_branch;
    const tree = await githubGet<{ tree: TreeEntry[]; truncated: boolean }>(
      token,
      `/repos/${owner}/${name}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
    );

    const warnings: string[] = [];
    if (tree.truncated) warnings.push('GitHub truncated the file listing, so some skills may be missing.');
    const candidates = tree.tree.filter((entry) => entry.type === 'blob' && isSkillFilePath(entry.path));
    if (candidates.length > MAX_IMPORT_FILES) {
      warnings.push(`Only the first ${MAX_IMPORT_FILES} SKILL.md files were imported.`);
    }

    const outcomes: ParseOutcome[] = [];
    for (const group of chunked(candidates.slice(0, MAX_IMPORT_FILES), BLOB_CONCURRENCY)) {
      outcomes.push(...(await Promise.all(group.map((entry) => readSkillBlob(token, owner, name, entry)))));
    }

    const results: ImportItemResult[] = [];
    const items = [];
    for (const outcome of outcomes) {
      if (!outcome.ok) {
        results.push({ path: outcome.path, status: 'invalid', reason: outcome.reason });
      } else {
        items.push({ ...outcome.skill, importedFrom: `github:${owner}/${name}@${branch}:${outcome.skill.path}` });
      }
    }
    for (const batch of batchItems(items)) {
      results.push(...(await ctx.runMutation(api.imports.importSkills, { items: batch })));
    }

    return { repository: `${owner}/${name}`, branch, scanned: candidates.length, warnings, results };
  },
});
