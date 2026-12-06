'use client';

import { useRouter } from 'next/navigation';
import { useState, type SubmitEvent } from 'react';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { Button } from '@ui-sdk/react/button';
import { Field, FieldDescription, FieldLabel } from '@ui-sdk/react/field';
import { Input } from '@ui-sdk/react/input';
import { Textarea } from '@ui-sdk/react/textarea';
import { Timeline, TimelineItem, TimelineMarker, TimelineTitle } from '@ui-sdk/react/timeline';
import { errorMessage, useSkillMutations } from '@/lib/hooks/use-skills';
import { buildSkillFromBrief, toSkillId, type SkillBrief } from '@/lib/skills/model';
import { cn } from '@/lib/utils';

const STEPS = [
  { value: 'name', title: 'Name' },
  { value: 'purpose', title: 'Purpose' },
  { value: 'steps', title: 'Steps' },
  { value: 'review', title: 'Review' },
] as const;

/** Walks through the parts every skill needs, then writes the SKILL.md from the answers. */
export function CreateSkillWizard() {
  const router = useRouter();
  const { createSkill } = useSkillMutations();
  const [step, setStep] = useState(0);
  const [brief, setBrief] = useState<SkillBrief>({ name: '', purpose: '', triggers: '', steps: '' });
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const set = (key: keyof SkillBrief) => (value: string) => setBrief((current) => ({ ...current, [key]: value }));
  const folder = toSkillId(brief.name);
  const ready = [folder !== '', brief.purpose.trim() !== '' && brief.triggers.trim() !== '', true, true][step];
  const last = step === STEPS.length - 1;

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready) return;
    if (!last) return setStep(step + 1);
    setError(null);
    setCreating(true);
    try {
      router.push(`/skills/${await createSkill(buildSkillFromBrief(brief))}`);
    } catch (caught) {
      setError(errorMessage(caught));
      setCreating(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5">
      <Timeline orientation="horizontal" loop={false} aria-label="New skill steps" className="flex">
        {STEPS.map((item, index) => {
          const status = index < step ? 'complete' : index === step ? 'current' : 'upcoming';
          return (
            <TimelineItem
              key={item.value}
              value={item.value}
              status={status}
              className="relative flex flex-1 items-center gap-2 pr-2 after:h-px after:flex-1 after:bg-border last:pr-0 last:after:hidden data-complete:after:bg-primary"
            >
              <TimelineMarker
                className={cn(
                  'flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-medium tabular-nums',
                  status === 'upcoming' ? 'border-border text-muted-foreground' : 'border-primary bg-primary text-primary-foreground',
                )}
              >
                {status === 'complete' ? <Check aria-hidden="true" className="size-3.5" /> : index + 1}
              </TimelineMarker>
              <TimelineTitle className={cn('text-sm', status === 'current' ? 'font-medium' : 'text-muted-foreground')}>
                {item.title}
              </TimelineTitle>
            </TimelineItem>
          );
        })}
      </Timeline>

      {step === 0 && (
        <Field>
          <FieldLabel>What is the skill called?</FieldLabel>
          <Input id="new-skill-name" value={brief.name} onChange={(event) => set('name')(event.target.value)} placeholder="Incident summaries" autoFocus className="w-full" />
          <FieldDescription>
            {folder ? (
              <>
                Saved as <code className="font-mono">{folder}/SKILL.md</code>. Agents see this name, so keep it short and specific.
              </>
            ) : (
              'A short, specific name. It becomes the skill’s folder name.'
            )}
          </FieldDescription>
        </Field>
      )}

      {step === 1 && (
        <>
          <Field>
            <FieldLabel>What does it do?</FieldLabel>
            <Textarea
              value={brief.purpose}
              onValueChange={set('purpose')}
              rows={2}
              autoResize
              autoFocus
              placeholder="Summarises incident reports into a timeline for the postmortem."
              className="w-full"
            />
            <FieldDescription>One sentence on the result it produces.</FieldDescription>
          </Field>
          <Field>
            <FieldLabel>When should an agent use it?</FieldLabel>
            <Textarea
              value={brief.triggers}
              onValueChange={set('triggers')}
              rows={3}
              autoResize
              placeholder={'An incident closes\nSomeone asks for a postmortem draft'}
              className="w-full"
            />
            <FieldDescription>One request or situation per line. Agents read these to decide whether to load the skill.</FieldDescription>
          </Field>
        </>
      )}

      {step === 2 && (
        <Field>
          <FieldLabel>What steps should it follow?</FieldLabel>
          <Textarea
            value={brief.steps}
            onValueChange={set('steps')}
            rows={5}
            autoResize
            autoFocus
            placeholder={'Read the incident channel and the alert history\nList events in time order\nWrite the summary with impact and follow-ups'}
            className="max-h-64 w-full"
          />
          <FieldDescription>One step per line, in order. You can skip this and write the workflow in the editor.</FieldDescription>
        </Field>
      )}

      {step === 3 && (
        <section aria-labelledby="new-skill-preview" className="flex flex-col gap-2">
          <h3 id="new-skill-preview" className="text-sm font-medium">
            {folder}/SKILL.md
          </h3>
          <pre className="max-h-72 overflow-auto rounded-md border border-border bg-muted/40 p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap">
            {buildSkillFromBrief(brief)}
          </pre>
          <p className="text-xs text-muted-foreground">It opens in the editor, where the checks show what to improve next.</p>
        </section>
      )}

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <div className="flex items-center justify-between gap-2">
        {step > 0 ? (
          <Button type="button" data-variant="ghost" onClick={() => setStep(step - 1)} disabled={creating}>
            <ArrowLeft aria-hidden="true" className="size-4" />
            Back
          </Button>
        ) : (
          <span />
        )}
        <Button type="submit" data-variant="solid" disabled={!ready || creating}>
          {last ? (creating ? 'Creating…' : 'Create and open') : step === 2 && !brief.steps.trim() ? 'Skip' : 'Next'}
          {!last && <ArrowRight aria-hidden="true" className="size-4" />}
        </Button>
      </div>
    </form>
  );
}
