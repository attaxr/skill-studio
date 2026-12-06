'use client';

import { useState } from 'react';
import { useConvex } from 'convex/react';
import { ChevronDown, Sparkles } from 'lucide-react';
import { confirm } from '@ui-sdk/react/alert-dialog';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@ui-sdk/react/menu';
import { toast } from '@ui-sdk/react/toast';
import { api } from '@/convex/_generated/api';
import type { Id } from '@/convex/_generated/dataModel';
import { analyzeSkill, findingKey, type AiFinding } from '@/lib/analysis';
import { errorMessage } from '@/lib/hooks/use-skills';

export interface SkillHealth {
  score: number;
  errors: number;
  warnings: number;
  suggestions: number;
}

const AI_CONCURRENCY = 3;
const plural = (count: number, one: string) => `${count} ${count === 1 ? one : `${one}s`}`;

export function AnalyseAllButton({
  skillIds,
  onResults,
}: {
  skillIds: string[];
  onResults: (results: Map<string, SkillHealth>) => void;
}) {
  const convex = useConvex();
  const [progress, setProgress] = useState<string | null>(null);

  async function scoreSkills() {
    const inputs = await convex.query(api.skills.fixInputs, { ids: skillIds as Id<'skills'>[] });
    const results = new Map<string, SkillHealth>();
    for (const skill of inputs) {
      const dismissed = new Set(skill.dismissed);
      const report = analyzeSkill(skill.content, skill.slug, skill.aiFindings as AiFinding[]);
      const open = report.findings.filter((finding) => !dismissed.has(findingKey(finding)));
      const count = (severity: string) => open.filter((finding) => finding.severity === severity).length;
      results.set(skill.id, { score: report.overall, errors: count('error'), warnings: count('warning'), suggestions: count('suggestion') });
    }
    onResults(results);
    return results;
  }

  async function quickCheck() {
    setProgress('Analysing…');
    try {
      const results = await scoreSkills();
      const withErrors = [...results.values()].filter((health) => health.errors > 0).length;
      toast(`Analysed ${plural(results.size, 'skill')}. ${withErrors} with errors.`);
    } catch (caught) {
      toast.error(`Analysis failed: ${errorMessage(caught)}`);
    } finally {
      setProgress(null);
    }
  }

  async function aiReview() {
    const agreed = await confirm({
      title: `Run the AI review on ${plural(skillIds.length, 'skill')}?`,
      description: `Sends each skill to your default AI provider, ${plural(skillIds.length, 'request')} in all. New findings replace each skill's previous AI findings; ones you dismissed stay dismissed.`,
      confirmLabel: 'Run AI review',
    });
    if (!agreed) return;

    const inputs = await convex.query(api.skills.fixInputs, { ids: skillIds as Id<'skills'>[] });
    let done = 0;
    const failed: string[] = [];
    const review = async (skill: (typeof inputs)[number]) => {
      try {
        await convex.action(api.ai.review, { skillId: skill.id, content: skill.content });
      } catch (caught) {
        failed.push(`${skill.slug}: ${errorMessage(caught)}`);
      }
      done += 1;
      setProgress(`Reviewing ${done}/${inputs.length}…`);
    };

    setProgress(`Reviewing 0/${inputs.length}…`);
    try {
      // One request first, so a missing provider or bad key stops the run instead of failing every skill.
      const [first, ...rest] = inputs;
      if (first) await review(first);
      if (failed.length === 1 && done === 1) {
        toast.error(`AI review stopped. ${failed[0]}`);
        return;
      }
      const queue = [...rest];
      await Promise.all(
        Array.from({ length: AI_CONCURRENCY }, async () => {
          for (let next = queue.shift(); next; next = queue.shift()) await review(next);
        }),
      );
      const results = await scoreSkills();
      const withErrors = [...results.values()].filter((health) => health.errors > 0).length;
      if (failed.length > 0) {
        toast.error(`Reviewed ${inputs.length - failed.length} of ${inputs.length}. Failed: ${failed.slice(0, 3).join('; ')}${failed.length > 3 ? '…' : ''}`);
      } else {
        toast.success(`AI reviewed ${plural(inputs.length, 'skill')}. ${withErrors} with errors.`);
      }
    } catch (caught) {
      toast.error(`AI review failed: ${errorMessage(caught)}`);
    } finally {
      setProgress(null);
    }
  }

  return (
    <Menu>
      <MenuTrigger disabled={progress !== null || skillIds.length === 0} className="shrink-0">
        <Sparkles aria-hidden="true" className="size-4" />
        {progress ?? 'Analyse all'}
        <ChevronDown aria-hidden="true" className="size-4" />
      </MenuTrigger>
      <MenuContent align="end">
        <MenuItem onSelect={() => void quickCheck()}>Quick check</MenuItem>
        <MenuItem onSelect={() => void aiReview()}>With AI review</MenuItem>
      </MenuContent>
    </Menu>
  );
}
