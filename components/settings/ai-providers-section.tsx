'use client';

import { useState } from 'react';
import type { Id } from '@/convex/_generated/dataModel';
import { PROVIDER_PRESETS, type ProviderKind } from '@/lib/ai/providers';
import { useAiProviderActions, useAiProviders } from '@/lib/hooks/use-settings';
import { errorMessage } from '@/lib/hooks/use-skills';
import { CheckCircle2, CircleAlert, MoreHorizontal, Plus } from 'lucide-react';
import { Button } from '@ui-sdk/react/button';
import { confirm } from '@ui-sdk/react/alert-dialog';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@ui-sdk/react/menu';
import { Radio, RadioGroup, RadioIndicator } from '@ui-sdk/react/radio';
import { emptyDraft, ProviderForm, type ProviderDraft } from './provider-form';

type Provider = NonNullable<ReturnType<typeof useAiProviders>>[number];
type ProviderId = Id<'aiProviders'>;
type Editor = { mode: 'create' } | { mode: 'edit'; provider: Provider } | null;

interface TestOutcome {
  ok: boolean;
  message: string;
}

function draftFor(editor: Exclude<Editor, null>): ProviderDraft {
  if (editor.mode === 'create') return emptyDraft();
  const { provider } = editor;
  return {
    id: provider.id,
    kind: provider.kind as ProviderKind,
    label: provider.label,
    baseUrl: provider.baseUrl,
    model: provider.model ?? '',
    apiKey: '',
  };
}

interface ProviderRowProps {
  provider: Provider;
  outcome: TestOutcome | null;
  onTest: () => Promise<void>;
  onEdit: () => void;
  onRemove: () => void;
}

function ProviderRow({ provider, outcome, onTest, onEdit, onRemove }: ProviderRowProps) {
  const presetLabel = PROVIDER_PRESETS[provider.kind as ProviderKind]?.label;
  const keyLabel = provider.keyHint ? `key …${provider.keyHint}` : 'key saved';

  return (
    <li className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:gap-4">
      <Radio value={provider.id} aria-label={`Use ${provider.label} for AI features`} className="mt-0.5 shrink-0">
        <RadioIndicator />
      </Radio>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="font-medium">{provider.label}</span>
          {presetLabel && presetLabel !== provider.label && <span className="text-xs text-muted-foreground">{presetLabel}</span>}
          {provider.isDefault && (
            <span className="rounded-sm bg-primary/10 px-1.5 py-0.5 text-xs font-medium text-primary">Used for AI</span>
          )}
        </div>
        <p className="truncate text-xs text-muted-foreground">
          <span className="font-mono">{provider.model ?? 'no model'}</span> · {keyLabel} ·{' '}
          <span className="font-mono">{provider.baseUrl}</span>
        </p>
        {outcome && (
          <p role="status" className={`flex items-center gap-1.5 pt-1 text-sm ${outcome.ok ? 'text-success' : 'text-destructive'}`}>
            {outcome.ok ? (
              <CheckCircle2 aria-hidden="true" className="size-4 shrink-0" />
            ) : (
              <CircleAlert aria-hidden="true" className="size-4 shrink-0" />
            )}
            {outcome.message}
          </p>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <Button data-size="sm" onClick={onTest}>
          Test<span className="sr-only"> {provider.label}</span>
        </Button>
        <Button data-size="sm" onClick={onEdit}>
          Edit<span className="sr-only"> {provider.label}</span>
        </Button>
        <Menu>
          <MenuTrigger data-variant="ghost" aria-label={`More actions for ${provider.label}`} className="size-8 px-0">
            <MoreHorizontal aria-hidden="true" className="size-4" />
          </MenuTrigger>
          <MenuContent align="end">
            <MenuItem destructive onSelect={onRemove}>
              Remove provider
            </MenuItem>
          </MenuContent>
        </Menu>
      </div>
    </li>
  );
}

export function AiProvidersSection() {
  const providers = useAiProviders();
  const { save, remove, test, setDefault } = useAiProviderActions();
  const [editor, setEditor] = useState<Editor>(null);
  const [outcomes, setOutcomes] = useState<Partial<Record<ProviderId, TestOutcome>>>({});
  const [error, setError] = useState<string | null>(null);

  async function runTest(id: ProviderId) {
    try {
      const outcome = await test({ id });
      setOutcomes((current) => ({ ...current, [id]: outcome }));
    } catch (caught) {
      setOutcomes((current) => ({ ...current, [id]: { ok: false, message: errorMessage(caught) } }));
    }
  }

  async function chooseDefault(id: string) {
    setError(null);
    try {
      await setDefault({ id: id as ProviderId });
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }

  async function handleSave(draft: ProviderDraft) {
    const id = await save({
      id: draft.id,
      kind: draft.kind,
      label: draft.label,
      baseUrl: draft.baseUrl,
      model: draft.model || undefined,
      apiKey: draft.apiKey || undefined,
    });
    setEditor(null);
    setError(null);
    await runTest(id);
  }

  async function handleRemove(provider: Provider) {
    const agreed = await confirm({
      title: `Remove ${provider.label}?`,
      description: 'Its saved API key is deleted. AI features switch to another provider if you have one.',
      confirmLabel: 'Remove provider',
    });
    if (!agreed) return;
    setError(null);
    try {
      await remove({ id: provider.id });
      if (editor?.mode === 'edit' && editor.provider.id === provider.id) setEditor(null);
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }

  return (
    <section id="ai-providers" aria-labelledby="ai-providers-heading" className="flex scroll-mt-20 flex-col gap-5 lg:scroll-mt-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex max-w-prose flex-col gap-1">
          <h2 id="ai-providers-heading" className="text-lg font-semibold text-foreground">
            AI providers
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            AI review and selection edits use the provider you pick here. Keys are encrypted before they are stored.
          </p>
        </div>
        {editor === null && (
          <Button data-variant="solid" onClick={() => setEditor({ mode: 'create' })}>
            <Plus aria-hidden="true" className="size-4" />
            Add provider
          </Button>
        )}
      </div>

      {editor && (
        <ProviderForm
          key={editor.mode === 'create' ? 'create' : editor.provider.id}
          initial={draftFor(editor)}
          keyHint={editor.mode === 'edit' ? editor.provider.keyHint : ''}
          onSave={handleSave}
          onCancel={() => setEditor(null)}
        />
      )}

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      {providers === undefined && (
        <p role="status" className="text-sm text-muted-foreground">
          Loading providers…
        </p>
      )}
      {providers?.length === 0 && (
        <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">
          No provider yet. Add one to turn on AI review and selection edits; the rule-based checks work without it.
        </p>
      )}
      {providers && providers.length > 0 && (
        <RadioGroup
          aria-label="Provider used for AI features"
          value={providers.find((provider) => provider.isDefault)?.id ?? null}
          onValueChange={(next) => next && void chooseDefault(next)}
          render={<ul />}
          className="divide-y divide-border border-y border-border"
        >
          {providers.map((provider) => (
            <ProviderRow
              key={provider.id}
              provider={provider}
              outcome={outcomes[provider.id] ?? provider.lastTest}
              onTest={() => runTest(provider.id)}
              onEdit={() => setEditor({ mode: 'edit', provider })}
              onRemove={() => void handleRemove(provider)}
            />
          ))}
        </RadioGroup>
      )}
    </section>
  );
}
