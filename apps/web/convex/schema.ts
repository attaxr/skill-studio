import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';

export default defineSchema({
  categories: defineTable({
    name: v.string(),
    order: v.number(),
    createdAt: v.number(),
  })
    .index('by_name', ['name'])
    .index('by_order', ['order']),

  skills: defineTable({
    slug: v.string(),
    name: v.string(),
    description: v.string(),
    content: v.string(),
    updatedAt: v.number(),
    aiReviewedAt: v.optional(v.number()),
    categoryId: v.optional(v.id('categories')),
    importedFrom: v.optional(v.string()),
  })
    .index('by_slug', ['slug'])
    .index('by_updated', ['updatedAt'])
    .index('by_category', ['categoryId']),

  skillFiles: defineTable({
    skillId: v.id('skills'),
    path: v.string(),
    content: v.string(),
    updatedAt: v.number(),
  })
    .index('by_skill', ['skillId'])
    .index('by_skill_path', ['skillId', 'path']),

  skillVersions: defineTable({
    skillId: v.id('skills'),
    content: v.string(),
    createdAt: v.number(),
  }).index('by_skill', ['skillId']),

  analyses: defineTable({
    skillId: v.id('skills'),
    versionId: v.optional(v.id('skillVersions')),
    overall: v.number(),
    findingCount: v.number(),
    errorCount: v.number(),
    warningCount: v.number(),
    dimensions: v.array(v.object({ id: v.string(), score: v.number() })),
    createdAt: v.number(),
  }).index('by_skill', ['skillId']),

  recommendations: defineTable({
    skillId: v.id('skills'),
    key: v.string(),
    source: v.union(v.literal('rule'), v.literal('ai')),
    status: v.union(v.literal('open'), v.literal('dismissed')),
    finding: v.any(),
    updatedAt: v.number(),
  })
    .index('by_skill', ['skillId'])
    .index('by_skill_key', ['skillId', 'key']),

  aiProviders: defineTable({
    kind: v.string(),
    label: v.string(),
    baseUrl: v.string(),
    model: v.optional(v.string()),
    ciphertext: v.string(),
    iv: v.string(),
    keyHint: v.string(),
    isDefault: v.optional(v.boolean()),
    lastTest: v.optional(v.object({ ok: v.boolean(), message: v.string(), testedAt: v.number() })),
    createdAt: v.number(),
    updatedAt: v.number(),
  }),
  // Shared by every action, so parallel calls to a failing provider stop together.
  aiCircuits: defineTable({
    providerId: v.id('aiProviders'),
    failures: v.number(),
    openUntil: v.number(),
    probeUntil: v.number(),
  }).index('by_provider', ['providerId']),
  githubConnections: defineTable({
    login: v.string(),
    ciphertext: v.string(),
    iv: v.string(),
    connectedAt: v.number(),
  }),
});
