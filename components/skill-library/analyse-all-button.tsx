'use client';

import { useState } from 'react';
import { useConvex } from 'convex/react';
import { Sparkles } from 'lucide-react';
import { Button } from '@ui-sdk/react/button';
import { toast } from '@ui-sdk/react/toast';
import { api } from '@/convex/_generated/api';
import type { Id } from '@/convex/_generated/dataModel';
import { analyzeSkill, findingKey } from '@/lib/analysis';
import { errorMessage } from '@/lib/hooks/use-skills';

export interface SkillHealth {
  score: number;
  errors: number;
  warnings: number;
  suggestions: number;
}

export function AnalyseAllButton({
  skillIds,
  onResults,
}: {
  skillIds: string[];
  onResults: (results: Map<string, SkillHealth>) => void;
}) {
  const convex = useConvex();
  const [busy, setBusy] = useState(false);

  async function analyseAll() {
    setBusy(true);
    try {
      const inputs = await convex.query(api.skills.fixInputs, { ids: skillIds as Id<'skills'>[] });
      const results = new Map<string, SkillHealth>();
      for (const skill of inputs) {
        const dismissed = new Set(skill.dismissed);
        const report = analyzeSkill(skill.content, skill.slug);
        const open = report.findings.filter((finding) => !dismissed.has(findingKey(finding)));
        const count = (severity: string) => open.filter((finding) => finding.severity === severity).length;
        results.set(skill.id, { score: report.overall, errors: count('error'), warnings: count('warning'), suggestions: count('suggestion') });
      }
      onResults(results);
      const needWork = [...results.values()].filter((health) => health.errors > 0).length;
      toast(`Analysed ${results.size} ${results.size === 1 ? 'skill' : 'skills'}. ${needWork} with errors.`);
    } catch (caught) {
      toast.error(`Analysis failed: ${errorMessage(caught)}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button onClick={analyseAll} disabled={busy || skillIds.length === 0} className="shrink-0">
      <Sparkles aria-hidden="true" className="size-4" />
      {busy ? 'Analysing…' : 'Analyse all'}
    </Button>
  );
}
