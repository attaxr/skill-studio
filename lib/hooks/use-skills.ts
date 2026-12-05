'use client';

import { useMutation, useQuery } from 'convex/react';
import { ConvexError } from 'convex/values';
import { api } from '@/convex/_generated/api';
import type { Id } from '@/convex/_generated/dataModel';
import { findingKey, type AiFinding, type AnalysisReport, type Finding } from '@/lib/analysis';
import type { SkillDocument, SkillSummary } from '@/lib/skills/model';

const GENERIC_ERROR = 'Something went wrong. Try again.';

export function errorMessage(error: unknown): string {
  return error instanceof ConvexError && typeof error.data === 'string' ? error.data : GENERIC_ERROR;
}

export function aiFindingKey(finding: AiFinding): string {
  return `ai|${finding.title}|${finding.quote}`;
}

function asSkillId(id: string): Id<'skills'> {
  return id as Id<'skills'>;
}

function summarise(report: AnalysisReport) {
  return {
    overall: report.overall,
    findingCount: report.findings.length,
    errorCount: report.findings.filter((finding) => finding.severity === 'error').length,
    warningCount: report.findings.filter((finding) => finding.severity === 'warning').length,
    dimensions: report.scores.map((score) => ({ id: score.id, score: score.score })),
  };
}

export function useSkillLibrary(): SkillSummary[] | undefined {
  return useQuery(api.skills.list);
}

export function useSkillDocument(skillId: string | null): SkillDocument | null | undefined {
  return useQuery(api.skills.get, skillId ? { id: asSkillId(skillId) } : 'skip');
}

export function useRecommendations(skillId: string | null) {
  return useQuery(api.recommendations.list, skillId ? { skillId: asSkillId(skillId) } : 'skip');
}

export function useSkillMutations() {
  const createMutation = useMutation(api.skills.create);
  const saveMutation = useMutation(api.skills.save);
  const removeMutation = useMutation(api.skills.remove);
  const seedMutation = useMutation(api.skills.seedStarters);
  const replaceAiMutation = useMutation(api.recommendations.replaceAiFindings);
  const dismissMutation = useMutation(api.recommendations.dismiss);
  const restoreMutation = useMutation(api.recommendations.restoreDismissed);
  const recordAnalysisMutation = useMutation(api.analyses.record);

  return {
    createSkill: (name: string) => createMutation({ name }),
    saveSkill: (skillId: string, content: string) => saveMutation({ id: asSkillId(skillId), content }),
    removeSkill: (skillId: string) => removeMutation({ id: asSkillId(skillId) }),
    seedStarters: () => seedMutation({}),
    replaceAiFindings: (skillId: string, findings: AiFinding[]) =>
      replaceAiMutation({
        skillId: asSkillId(skillId),
        findings: findings.map((finding) => ({ key: aiFindingKey(finding), finding })),
      }),
    dismissFinding: (skillId: string, finding: Finding) =>
      dismissMutation({
        skillId: asSkillId(skillId),
        key: findingKey(finding),
        source: finding.source ?? 'rule',
        finding,
      }),
    restoreDismissed: (skillId: string) => restoreMutation({ skillId: asSkillId(skillId) }),
    recordAnalysis: (skillId: string, versionId: Id<'skillVersions'> | null, report: AnalysisReport) =>
      recordAnalysisMutation({ skillId: asSkillId(skillId), versionId: versionId ?? undefined, ...summarise(report) }),
  };
}
