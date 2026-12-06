'use client';

import { convexQuery, useConvexMutation } from '@convex-dev/react-query';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ConvexError } from 'convex/values';
import { revalidateLibrary } from '@/app/actions';
import type { FunctionReturnType } from 'convex/server';
import { api } from '@/convex/_generated/api';
import type { Id } from '@/convex/_generated/dataModel';
import { findingKey, type AnalysisReport, type Finding } from '@/lib/analysis';
import type { SkillDocument, SkillSummary } from '@/lib/skills/model';

const GENERIC_ERROR = 'Something went wrong. Try again.';

export function errorMessage(error: unknown): string {
  if (error instanceof ConvexError && typeof error.data === 'string') return error.data;
  return error instanceof Error && error.message && !error.message.includes('[CONVEX') ? error.message : GENERIC_ERROR;
}

const asSkillId = (id: string) => id as Id<'skills'>;

function summarise(report: AnalysisReport) {
  return {
    overall: report.overall,
    findingCount: report.findings.length,
    errorCount: report.findings.filter((finding) => finding.severity === 'error').length,
    warningCount: report.findings.filter((finding) => finding.severity === 'warning').length,
    dimensions: report.scores.map((score) => ({ id: score.id, score: score.score })),
  };
}

const isServer = typeof window === 'undefined';

// TanStack stamps and checks data with Date.now(), which prerendering rejects. The server render only needs the
// cached first paint, so it skips the query; in the browser the query starts from that data and Convex keeps it live.
function seeded<T>(initialData: T | undefined) {
  return initialData === undefined ? {} : { initialData, initialDataUpdatedAt: 0 };
}

export type LibraryData = FunctionReturnType<typeof api.skills.list>;
export type SkillData = FunctionReturnType<typeof api.skills.get>;

export function useSkillLibrary(initialData?: LibraryData | null): SkillSummary[] | undefined {
  if (isServer) return initialData ?? undefined;
  // eslint-disable-next-line react-hooks/rules-of-hooks -- isServer never changes within one environment
  return useQuery({ ...convexQuery(api.skills.list, {}), ...seeded(initialData ?? undefined) }).data;
}

export function useSkillDocument(skillId: string, initialData?: SkillData): SkillDocument | null | undefined {
  if (isServer) return initialData;
  // eslint-disable-next-line react-hooks/rules-of-hooks -- isServer never changes within one environment
  return useQuery({ ...convexQuery(api.skills.get, { id: asSkillId(skillId) }), ...seeded(initialData) }).data;
}

export function useRecommendations(skillId: string) {
  return useQuery(convexQuery(api.recommendations.list, { skillId: asSkillId(skillId) })).data;
}

function useRevalidating<Args, Result>(mutationFn: (args: Args) => Promise<Result>, skillOf?: (args: Args) => string) {
  return useMutation({
    mutationFn,
    onSuccess: (_result, args) => void revalidateLibrary(skillOf?.(args)),
  }).mutateAsync;
}

export function useSkillMutations() {
  const create = useRevalidating(useConvexMutation(api.skills.create));
  const save = useRevalidating(useConvexMutation(api.skills.save), (args) => args.id);
  const remove = useRevalidating(useConvexMutation(api.skills.remove), (args) => args.id);
  const seed = useRevalidating(useConvexMutation(api.skills.seedStarters));
  const dismiss = useMutation({ mutationFn: useConvexMutation(api.recommendations.dismiss) }).mutateAsync;
  const restore = useMutation({ mutationFn: useConvexMutation(api.recommendations.restoreDismissed) }).mutateAsync;
  const record = useMutation({ mutationFn: useConvexMutation(api.analyses.record) }).mutateAsync;

  return {
    createSkill: (content: string) => create({ content }),
    saveSkill: (skillId: string, content: string) => save({ id: asSkillId(skillId), content }),
    removeSkill: (skillId: string) => remove({ id: asSkillId(skillId) }),
    seedStarters: () => seed({}),
    dismissFinding: (skillId: string, finding: Finding) =>
      dismiss({ skillId: asSkillId(skillId), key: findingKey(finding), source: finding.source ?? 'rule', finding }),
    restoreDismissed: (skillId: string) => restore({ skillId: asSkillId(skillId) }),
    recordAnalysis: (skillId: string, versionId: Id<'skillVersions'> | null, report: AnalysisReport) =>
      record({ skillId: asSkillId(skillId), versionId: versionId ?? undefined, ...summarise(report) }),
  };
}

export { useRevalidating };

export function useSkillFiles(skillId: string) {
  const files = useQuery(convexQuery(api.skills.files, { skillId: asSkillId(skillId) })).data;
  const save = useMutation({ mutationFn: useConvexMutation(api.skills.saveFiles) }).mutateAsync;
  const remove = useMutation({ mutationFn: useConvexMutation(api.skills.removeFile) }).mutateAsync;
  return {
    files,
    saveFiles: (incoming: { path: string; content: string }[]) => save({ skillId: asSkillId(skillId), files: incoming }),
    removeFile: (path: string) => remove({ skillId: asSkillId(skillId), path }),
  };
}
