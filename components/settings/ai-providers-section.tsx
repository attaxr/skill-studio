'use client';

import { useState } from 'react';
import type { Id } from '@/convex/_generated/dataModel';
import { PROVIDER_PRESETS, type ProviderKind } from '@/lib/ai/providers';
import { useAiProviderActions, useAiProviders } from '@/lib/hooks/use-settings';
import { errorMessage } from '@/lib/hooks/use-skills';
import { buttonDanger, buttonPrimary, buttonSecondary } from '@/components/skill-studio/ui-classes';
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
  isTesting: boolean;
  isBusy: boolean;
  onTest: () => void;
  onEdit: () => void;
  onRemove: () => void;
}

function ProviderRow({ provider, outcome, isTesting, isBusy, onTest, onEdit, onRemove }: ProviderRowProps) {
  const presetLabel = PROVIDER_PRESETS[provider.kind as ProviderKind]?.label;
  const keyLabel = provider.keyHint ? `Key ends with ${provider.keyHint}` : 'Key saved';

  return (
    <li className="flex flex-col gap-3 py-4 lg:flex-row lg:items-center lg:justify-between lg:gap-6">
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="font-medium text-foreground">{provider.label}</span>
          {presetLabel && <span className="text-xs text-muted-foreground">{presetLabel}</span>}
        </div>
        <p className="truncate font-mono text-xs text-muted-foreground">{provider.baseUrl}</p>
        <p className="text-xs text-muted-foreground">
          {provider.model ? `Model ${provider.model}` : 'No default model'} · {keyLabel}
        </p>
        {outcome && (
          <p role="status" className={`pt-1 text-sm ${outcome.ok ? 'text-foreground' : 'text-destructive'}`}>
            {outcome.message}
          </p>
        )}
      </div>
      <div className="grid grid-cols-3 gap-2 lg:flex lg:shrink-0">
        <button type="button" onClick={onTest} disabled={isBusy} className={buttonSecondary}>
          {isTesting ? 'Testing…' : 'Test'}
          <span className="sr-only"> {provider.label}</span>
        </button>
        <button type="button" onClick={onEdit} disabled={isBusy} className={buttonSecondary}>
          Edit
          <span className="sr-only"> {provider.label}</span>
        </button>
        <button type="button" onClick={onRemove} disabled={isBusy} className={buttonDanger}>
          Remove
          <span className="sr-only"> {provider.label}</span>
        </button>
      </div>
    </li>
  );
}

export function AiProvidersSection() {
  const providers = useAiProviders();
  const { save, remove, test } = useAiProviderActions();
  const [editor, setEditor] = useState<Editor>(null);
  const [testingId, setTestingId] = useState<ProviderId | null>(null);
  const [outcomes, setOutcomes] = useState<Partial<Record<ProviderId, TestOutcome>>>({});
  const [error, setError] = useState<string | null>(null);

  async function runTest(id: ProviderId) {
    setTestingId(id);
    try {
      const outcome = await test({ id });
      setOutcomes((current) => ({ ...current, [id]: outcome }));
    } catch (caught) {
      setOutcomes((current) => ({ ...current, [id]: { ok: false, message: errorMessage(caught) } }));
    } finally {
      setTestingId(null);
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
    if (!window.confirm(`Remove ${provider.label}? Its saved API key will be deleted.`)) return;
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
            Save the API keys, base URLs, and models you use. Test a connection to confirm the key and endpoint work.
          </p>
        </div>
        {editor === null && (
          <button type="button" onClick={() => setEditor({ mode: 'create' })} className={buttonPrimary}>
            Add provider
          </button>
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
          No providers yet. Add one to save its API key, base URL, and model.
        </p>
      )}
      {providers && providers.length > 0 && (
        <ul aria-label="Configured AI providers" className="divide-y divide-border border-y border-border">
          {providers.map((provider) => (
            <ProviderRow
              key={provider.id}
              provider={provider}
              outcome={outcomes[provider.id] ?? provider.lastTest}
              isTesting={testingId === provider.id}
              isBusy={testingId !== null}
              onTest={() => void runTest(provider.id)}
              onEdit={() => setEditor({ mode: 'edit', provider })}
              onRemove={() => void handleRemove(provider)}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
