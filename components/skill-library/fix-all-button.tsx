'use client';

import { useConvex } from 'convex/react';
import { useConvexMutation } from '@convex-dev/react-query';
import { Wrench } from 'lucide-react';
import { Button } from '@ui-sdk/react/button';
import { confirm } from '@ui-sdk/react/alert-dialog';
import { toast } from '@ui-sdk/react/toast';
import { revalidateLibrary } from '@/app/actions';
import { api } from '@/convex/_generated/api';
import type { Id } from '@/convex/_generated/dataModel';
import { errorMessage } from '@/lib/hooks/use-skills';
import { autoFixSkill } from '@/lib/skills/fix-all';

const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

/** Applies every rule-based fix to the skills the table shows, after one confirmation. */
export function FixAllButton({ skillIds, onFixed }: { skillIds: string[]; onFixed: () => void }) {
  const convex = useConvex();
  const save = useConvexMutation(api.skills.save);

  async function fixAll() {
    let saved = 0;
    try {
      const inputs = await convex.query(api.skills.fixInputs, { ids: skillIds as Id<'skills'>[] });
      const planned = inputs
        .map((skill) => ({ skill, ...autoFixSkill(skill.content, skill.slug, new Set(skill.dismissed)) }))
        .filter((plan) => plan.applied > 0);
      if (planned.length === 0) {
        toast('Nothing to fix. Every skill already passes the automatic fixes.');
        return;
      }

      const fixCount = planned.reduce((sum, plan) => sum + plan.applied, 0);
      const agreed = await confirm({
        title: `Apply ${plural(fixCount, 'fix', 'fixes')} to ${plural(planned.length, 'skill')}?`,
        description:
          'Fixes frontmatter and rewrites wordy phrases. Quoted examples, findings you dismissed, and fixes that need judgment (casing, punctuation, deletions) are left for you. Each skill keeps its previous version in its history.',
        confirmLabel: 'Fix all',
      });
      if (!agreed) return;

      for (const plan of planned) {
        await save({ id: plan.skill.id, content: plan.content });
        saved += 1;
      }
      void revalidateLibrary();
      onFixed();
      toast.success(`Fixed ${plural(saved, 'skill')}.`);
    } catch (caught) {
      if (saved > 0) {
        void revalidateLibrary();
        onFixed();
      }
      toast.error(`Fix all stopped after ${plural(saved, 'skill')}: ${errorMessage(caught)}`);
    }
  }

  return (
    <Button onClick={fixAll} disabled={skillIds.length === 0} className="shrink-0">
      <Wrench aria-hidden="true" className="size-4" />
      Fix all
    </Button>
  );
}
