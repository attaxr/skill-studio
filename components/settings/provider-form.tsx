'use client';

import { useState, type FormEvent, type ReactNode } from 'react';
import type { Id } from '@/convex/_generated/dataModel';
import {
  API_KEY_MAX_LENGTH,
  checkBaseUrl,
  LABEL_MAX_LENGTH,
  MODEL_MAX_LENGTH,
  PROVIDER_KINDS,
  PROVIDER_PRESETS,
  type ProviderKind,
} from '@/lib/ai/providers';
import { errorMessage } from '@/lib/hooks/use-skills';
import { buttonPrimary, buttonSecondary, fieldInput } from '@/components/skill-studio/ui-classes';

export interface ProviderDraft {
  id?: Id<'aiProviders'>;
  kind: ProviderKind;
  label: string;
  baseUrl: string;
  model: string;
  apiKey: string;
}

export function emptyDraft(kind: ProviderKind = 'openai'): ProviderDraft {
  const preset = PROVIDER_PRESETS[kind];
  return { kind, label: preset.label, baseUrl: preset.baseUrl, model: '', apiKey: '' };
}

function validateDraft(draft: ProviderDraft): string | null {
  const preset = PROVIDER_PRESETS[draft.kind];
  const label = draft.label.trim();
  if (!label) return 'Enter a name for this provider.';
  if (label.length > LABEL_MAX_LENGTH) return `Keep the name under ${LABEL_MAX_LENGTH} characters.`;
  const url = checkBaseUrl(draft.baseUrl.trim() || preset.baseUrl);
  if (!url.ok) return url.message;
  if (preset.modelRequired && !draft.model.trim()) return 'Enter the model name this router should use.';
  if (!draft.id && !draft.apiKey.trim()) return 'Enter an API key.';
  return null;
}

function Field({
  id,
  label,
  hint,
  className,
  children,
}: {
  id: string;
  label: string;
  hint: string;
  className?: string;
  children: (hintId: string) => ReactNode;
}) {
  const hintId = `${id}-hint`;
  return (
    <div className={`flex min-w-0 flex-col gap-1.5 ${className ?? ''}`}>
      <label htmlFor={id} className="text-sm font-medium text-foreground">
        {label}
      </label>
      {children(hintId)}
      <p id={hintId} className="text-xs leading-relaxed text-muted-foreground">
        {hint}
      </p>
    </div>
  );
}

interface ProviderFormProps {
  initial: ProviderDraft;
  keyHint: string;
  onSave: (draft: ProviderDraft) => Promise<void>;
  onCancel: () => void;
}

export function ProviderForm({ initial, keyHint, onSave, onCancel }: ProviderFormProps) {
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const isEditing = Boolean(initial.id);
  const preset = PROVIDER_PRESETS[draft.kind];
  const isCustom = preset.group === 'custom';

  function update<K extends keyof ProviderDraft>(field: K, value: ProviderDraft[K]) {
    setDraft((current) => ({ ...current, [field]: value }));
  }

  function chooseKind(kind: ProviderKind) {
    setDraft((current) => {
      const hasDefaultLabel = current.label === '' || current.label === PROVIDER_PRESETS[current.kind].label;
      return {
        ...current,
        kind,
        baseUrl: PROVIDER_PRESETS[kind].baseUrl,
        label: hasDefaultLabel ? PROVIDER_PRESETS[kind].label : current.label,
      };
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = validateDraft(draft);
    if (message) {
      setError(message);
      return;
    }
    setError(null);
    setIsSaving(true);
    try {
      await onSave({
        ...draft,
        label: draft.label.trim(),
        baseUrl: draft.baseUrl.trim() || preset.baseUrl,
        model: draft.model.trim(),
        apiKey: draft.apiKey.trim(),
      });
    } catch (caught) {
      setError(errorMessage(caught));
      setIsSaving(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      autoComplete="off"
      aria-labelledby="provider-form-heading"
      className="flex flex-col gap-5 rounded-lg border border-border p-4 md:p-6"
    >
      <h3 id="provider-form-heading" className="text-base font-semibold text-foreground">
        {isEditing ? `Edit ${initial.label}` : 'Add a provider'}
      </h3>

      <div className="grid gap-4 md:grid-cols-2">
        <Field
          id="provider-kind"
          label="Provider type"
          hint={
            isEditing
              ? 'The type cannot be changed. Add a new provider to use a different type.'
              : 'Selecting a provider fills in its default base URL.'
          }
        >
          {(hintId) => (
            <select
              id="provider-kind"
              value={draft.kind}
              disabled={isEditing}
              onChange={(event) => chooseKind(event.target.value as ProviderKind)}
              aria-describedby={hintId}
              className={fieldInput}
            >
              <optgroup label="Major providers">
                {PROVIDER_KINDS.filter((kind) => PROVIDER_PRESETS[kind].group === 'major').map((kind) => (
                  <option key={kind} value={kind}>
                    {PROVIDER_PRESETS[kind].label}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Custom endpoints">
                {PROVIDER_KINDS.filter((kind) => PROVIDER_PRESETS[kind].group === 'custom').map((kind) => (
                  <option key={kind} value={kind}>
                    {PROVIDER_PRESETS[kind].label}
                  </option>
                ))}
              </optgroup>
            </select>
          )}
        </Field>

        <Field id="provider-label" label="Name" hint="Shown in your provider list, for example Work or Team gateway.">
          {(hintId) => (
            <input
              id="provider-label"
              value={draft.label}
              maxLength={LABEL_MAX_LENGTH}
              onChange={(event) => update('label', event.target.value)}
              placeholder={preset.label}
              aria-describedby={hintId}
              className={fieldInput}
            />
          )}
        </Field>

        <Field
          id="provider-base-url"
          label="Base URL"
          className="md:col-span-2"
          hint={
            isCustom
              ? 'The HTTPS base URL that serves the models endpoint, for example https://router.example.com/v1.'
              : 'Keep the default unless you route requests through a proxy or gateway.'
          }
        >
          {(hintId) => (
            <input
              id="provider-base-url"
              type="url"
              inputMode="url"
              spellCheck={false}
              value={draft.baseUrl}
              onChange={(event) => update('baseUrl', event.target.value)}
              placeholder={isCustom ? 'https://router.example.com/v1' : preset.baseUrl}
              aria-describedby={hintId}
              className={fieldInput}
            />
          )}
        </Field>

        <Field
          id="provider-model"
          label={preset.modelRequired ? 'Model name' : 'Model name (optional)'}
          hint={
            preset.modelRequired
              ? 'The model ID your router expects, for example the ID listed in its catalogue.'
              : 'Optional default model ID for this provider.'
          }
        >
          {(hintId) => (
            <input
              id="provider-model"
              spellCheck={false}
              value={draft.model}
              maxLength={MODEL_MAX_LENGTH}
              onChange={(event) => update('model', event.target.value)}
              placeholder={isCustom ? 'model-id' : 'Default model ID'}
              aria-describedby={hintId}
              className={fieldInput}
            />
          )}
        </Field>

        <Field
          id="provider-api-key"
          label="API key"
          hint={
            isEditing
              ? 'Leave blank to keep the saved key.'
              : 'Encrypted on the server. It is never shown again after saving.'
          }
        >
          {(hintId) => (
            <input
              id="provider-api-key"
              type="password"
              autoComplete="off"
              spellCheck={false}
              maxLength={API_KEY_MAX_LENGTH}
              value={draft.apiKey}
              onChange={(event) => update('apiKey', event.target.value)}
              placeholder={isEditing ? (keyHint ? `Ends with ${keyHint}` : 'Saved key') : 'Paste your API key'}
              aria-describedby={hintId}
              className={fieldInput}
            />
          )}
        </Field>
      </div>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" onClick={onCancel} className={`${buttonSecondary} w-full sm:w-auto`}>
          Cancel
        </button>
        <button type="submit" disabled={isSaving} className={`${buttonPrimary} w-full sm:w-auto`}>
          {isSaving ? 'Saving…' : 'Save and test'}
        </button>
      </div>
    </form>
  );
}
