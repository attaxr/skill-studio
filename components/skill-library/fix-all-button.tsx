'use client';

import { useState } from 'react';
import { useConvex } from 'convex/react';
import { useConvexMutation } from '@convex-dev/react-query';
import { History, Wrench } from 'lucide-react';
import { Button } from '@ui-sdk/react/button';
import { confirm } from '@ui-sdk/react/alert-dialog';
import { toast } from '@ui-sdk/react/toast';
import { IconButton } from '@/components/ui/icon-button';
import { revalidateLibrary } from '@/app/actions';
import { api } from '@/convex/_generated/api';
import type { Id } from '@/convex/_generated/dataModel';
import type { AiFinding } from '@/lib/analysis';
import { CIRCUIT_OPEN_PREFIX } from '@/lib/ai/resilience';
import { errorMessage } from '@/lib/hooks/use-skills';
import { applyAndRecord, autoFixSkill, remainingProblems, undoFix, type AppliedFix } from '@/lib/skills/fix-all';
import { FixTimeline, type FixRun, type TimelineFix } from './fix-timeline';

const AI_CONCURRENCY = 3;
const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

// These mean no further AI request can succeed in this run, so the rest get rule fixes only.
const stopsAi = (message: string) =>
  message.startsWith(CIRCUIT_OPEN_PREFIX) || message.startsWith('Add an AI provider') || message.startsWith('Set a model ID');

const CHANGED_SINCE = 'This skill changed after Fix all, so undo it from the skill’s version history instead.';

/** Finds the issues in every skill the table shows and fixes them: rule fixes first, then the AI for what is left. */
export function FixAllButton({ skillIds, onFixed }: { skillIds: string[]; onFixed: () => void }) {
  const convex = useConvex();
  const save = useConvexMutation(api.skills.save);
  const [running, setRunning] = useState(false);
  const [runs, setRuns] = useState<FixRun[]>([]);
  const [total, setTotal] = useState(0);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());

  const updateRun = (skillId: string, change: (run: FixRun) => FixRun) =>
    setRuns((current) => current.map((run) => (run.skillId === skillId ? change(run) : run)));

  const savedContent = async (skillId: string) =>
    (await convex.query(api.skills.fixInputs, { ids: [skillId as Id<'skills'>] }))[0]?.content;

  async function fixAll() {
    const agreed = await confirm({
      title: `Fix the issues in ${plural(skillIds.length, 'skill')}?`,
      description:
        'Applies every built-in fix, then sends what is left to your AI provider, one request per skill. AI edits are kept only when they pass the same checks. Skill names, quoted examples and findings you dismissed are left alone. A timeline shows each change as it happens, and you can undo any of them.',
      confirmLabel: 'Fix all',
    });
    if (!agreed) return;

    let saved = 0;
    let aiStopped: string | null = null;
    setRuns([]);
    setTotal(skillIds.length);
    setRunning(true);
    setOpen(true);

    const fixOne = async (skill: Awaited<ReturnType<typeof loadInputs>>[number]) => {
      setRuns((current) => [
        { skillId: skill.id, slug: skill.slug, status: 'fixing', at: new Date(), original: skill.content, content: skill.content, fixes: [] },
        ...current,
      ]);
      const dismissed = new Set(skill.dismissed);
      const aiFindings = skill.aiFindings as AiFinding[];
      const rules = autoFixSkill(skill.content, skill.slug, dismissed, aiFindings);
      let content = rules.content;
      const fixes: AppliedFix[] = [...rules.fixes];
      let note: string | undefined;

      const problems = aiStopped ? [] : remainingProblems(content, skill.slug, dismissed, aiFindings);
      if (problems.length > 0) {
        try {
          const { changes } = await convex.action(api.ai.fixSkill, { document: content, problems });
          const ai = applyAndRecord(content, changes, () => 'ai');
          if (ai.fixes.length > 0) {
            fixes.push(...ai.fixes);
            const again = autoFixSkill(ai.text, skill.slug, dismissed);
            content = again.content;
            fixes.push(...again.fixes);
          }
        } catch (caught) {
          const message = errorMessage(caught);
          if (stopsAi(message)) aiStopped ??= message;
          note = `AI skipped: ${message}`;
        }
      } else if (aiStopped) {
        note = 'Built-in fixes only, because the AI stopped.';
      }

      if (content !== skill.content) {
        await save({ id: skill.id, content });
        saved += 1;
      }
      updateRun(skill.id, (run) => ({
        ...run,
        status: fixes.length > 0 ? 'fixed' : 'unchanged',
        at: new Date(),
        content,
        note,
        fixes: fixes.map((fix, index): TimelineFix => ({ ...fix, key: `${skill.id}-${index}`, undone: false })),
      }));
    };

    const loadInputs = () => convex.query(api.skills.fixInputs, { ids: skillIds as Id<'skills'>[] });
    try {
      const queue = [...(await loadInputs())];
      // One skill first, so a missing provider stops the AI before the others start.
      const first = queue.shift();
      if (first) await fixOne(first);
      await Promise.all(
        Array.from({ length: AI_CONCURRENCY }, async () => {
          for (let next = queue.shift(); next; next = queue.shift()) {
            await fixOne(next).catch((caught) =>
              updateRun(next.id, (run) => ({ ...run, status: 'failed', at: new Date(), note: errorMessage(caught) })),
            );
          }
        }),
      );
      if (aiStopped) toast.error(`AI stopped early, so some skills got built-in fixes only. ${aiStopped}`);
    } catch (caught) {
      toast.error(`Fix all stopped after ${plural(saved, 'skill')}: ${errorMessage(caught)}`);
    } finally {
      if (saved > 0) {
        void revalidateLibrary();
        onFixed();
      }
      setRunning(false);
    }
  }

  async function withSkill(skillId: string, task: () => Promise<void>) {
    setPending((current) => new Set(current).add(skillId));
    try {
      await task();
      void revalidateLibrary();
      onFixed();
    } catch (caught) {
      toast.error(`Undo failed: ${errorMessage(caught)}`);
    } finally {
      setPending((current) => {
        const next = new Set(current);
        next.delete(skillId);
        return next;
      });
    }
  }

  const undoOne = (run: FixRun, fix: TimelineFix) =>
    withSkill(run.skillId, async () => {
      const current = await savedContent(run.skillId);
      if (current !== run.content) return void toast.error(CHANGED_SINCE);
      const content = undoFix(current, fix);
      if (content === null) return void toast.error('That change overlaps another fix. Use Undo all for this skill instead.');
      await save({ id: run.skillId as Id<'skills'>, content });
      updateRun(run.skillId, (latest) => ({
        ...latest,
        content,
        fixes: latest.fixes.map((item) => (item.key === fix.key ? { ...item, undone: true } : item)),
      }));
    });

  const undoAll = (run: FixRun) =>
    withSkill(run.skillId, async () => {
      if ((await savedContent(run.skillId)) !== run.content) return void toast.error(CHANGED_SINCE);
      await save({ id: run.skillId as Id<'skills'>, content: run.original });
      updateRun(run.skillId, (latest) => ({
        ...latest,
        content: run.original,
        fixes: latest.fixes.map((item) => ({ ...item, undone: true })),
      }));
    });

  return (
    <>
      <Button onClick={() => void fixAll()} disabled={running || skillIds.length === 0} className="shrink-0">
        <Wrench aria-hidden="true" className="size-4" />
        {running ? `Fixing ${runs.filter((run) => run.status !== 'fixing').length}/${total}…` : 'Fix all'}
      </Button>
      {runs.length > 0 && !open && (
        <IconButton label="Show the Fix all timeline" onClick={() => setOpen(true)}>
          <History aria-hidden="true" className="size-4" />
        </IconButton>
      )}
      <FixTimeline
        open={open}
        onOpenChange={setOpen}
        runs={runs}
        total={total}
        running={running}
        pending={pending}
        onUndoFix={(run, fix) => void undoOne(run, fix)}
        onUndoAll={(run) => void undoAll(run)}
      />
    </>
  );
}
