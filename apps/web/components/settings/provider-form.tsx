'use client';

import { useState, type SubmitEvent } from 'react';
import { ChevronDown, Eye, EyeOff } from 'lucide-react';
import { useAction } from 'convex/react';
import {
  Autocomplete,
  AutocompleteContent,
  AutocompleteEmpty,
  AutocompleteInput,
  AutocompleteItem,
  AutocompleteList,
  AutocompleteStatus,
  AutocompleteTrigger,
} from '@ui-sdk/react/autocomplete';
import { Button } from '@ui-sdk/react/button';
import { Field, FieldDescription, FieldLabel } from '@ui-sdk/react/field';
import { Input } from '@ui-sdk/react/input';
import { PasswordInput, PasswordInputControl, PasswordInputToggle } from '@ui-sdk/react/password-input';
import { ChoiceSelect } from '@/components/ui/choice-select';
import { api } from '@/convex/_generated/api';
import type { Id } from '@/convex/_generated/dataModel';
import {
  API_KEY_MAX_LENGTH,
  checkBaseUrl,
  LABEL_MAX_LENGTH,
  MODEL_MAX_LENGTH,
  MODEL_PLACEHOLDERS,
  PROVIDER_KINDS,
  PROVIDER_PRESETS,
  type ProviderKind,
} from '@/lib/ai/providers';
import { errorMessage } from '@/lib/hooks/use-skills';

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
  if (!draft.model.trim()) return 'Enter the model ID the AI features should use.';
  if (!draft.id && !draft.apiKey.trim()) return 'Enter an API key.';
  return null;
}

interface ProviderFormProps {
  initial: ProviderDraft;
  keyHint: string;
  onSave: (draft: ProviderDraft) => Promise<void>;
  onCancel: () => void;
}

const KIND_CHOICES = [
  ...PROVIDER_KINDS.filter((kind) => PROVIDER_PRESETS[kind].group === 'major'),
  ...PROVIDER_KINDS.filter((kind) => PROVIDER_PRESETS[kind].group === 'custom'),
].map((kind) => ({ value: kind, label: PROVIDER_PRESETS[kind].label }));

export function ProviderForm({ initial, keyHint, onSave, onCancel }: ProviderFormProps) {
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const isEditing = Boolean(initial.id);
  const preset = PROVIDER_PRESETS[draft.kind];
  const isCustom = preset.group === 'custom';

  const listModels = useAction(api.aiProviders.listModels);
  const [models, setModels] = useState<{ key: string; ids: string[] } | null>(null);
  const [modelsStatus, setModelsStatus] = useState<{ loading: boolean; error: string | null }>({ loading: false, error: null });
  // The list depends on where it comes from and which key reads it.
  const modelsKey = `${draft.kind}|${draft.baseUrl.trim()}|${draft.apiKey.trim()}`;
  const modelIds = models?.key === modelsKey ? models.ids : [];
  // Opening the list shows every model; typing narrows it.
  const [isTyping, setIsTyping] = useState(false);

  async function loadModels() {
    if (models?.key === modelsKey || modelsStatus.loading) return;
    if (!draft.apiKey.trim() && !draft.id) {
      setModelsStatus({ loading: false, error: 'Enter the API key to load the model list.' });
      return;
    }
    setModelsStatus({ loading: true, error: null });
    try {
      const ids = await listModels({ id: draft.id, kind: draft.kind, baseUrl: draft.baseUrl.trim(), apiKey: draft.apiKey.trim() || undefined });
      setModels({ key: modelsKey, ids });
      setModelsStatus({ loading: false, error: null });
    } catch (caught) {
      setModelsStatus({ loading: false, error: errorMessage(caught) });
    }
  }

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

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = validateDraft(draft);
    if (message) {
      setError(message);
      return;
    }
    setError(null);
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
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      autoComplete="off"
      aria-labelledby="provider-form-heading"
      className="flex flex-col gap-5 rounded-lg border border-border bg-card p-4 md:p-6"
    >
      <h3 id="provider-form-heading" className="text-base font-semibold">
        {isEditing ? `Edit ${initial.label}` : 'Add a provider'}
      </h3>

      <div className="grid gap-x-4 gap-y-5 md:grid-cols-2">
        <Field disabled={isEditing}>
          <FieldLabel>Provider</FieldLabel>
          <ChoiceSelect items={KIND_CHOICES} value={draft.kind} onValueChange={(kind) => chooseKind(kind as ProviderKind)} disabled={isEditing} />
          <FieldDescription>
            {isEditing ? 'To use a different provider, add a new one.' : 'Fills in the provider’s standard address.'}
          </FieldDescription>
        </Field>

        <Field>
          <FieldLabel>Name</FieldLabel>
          <Input
            value={draft.label}
            maxLength={LABEL_MAX_LENGTH}
            onChange={(event) => update('label', event.target.value)}
            placeholder={preset.label}
          />
          <FieldDescription>How it appears in your list, like Work or Team gateway.</FieldDescription>
        </Field>

        <Field>
          <FieldLabel>Model ID</FieldLabel>
          <Autocomplete
            value={draft.model}
            onValueChange={(value, details) => {
              update('model', value);
              setIsTyping(details.reason === 'input-change');
            }}
            onOpenChange={(open, details) => {
              if (!open) return;
              if (details.reason !== 'input-change') setIsTyping(false);
              void loadModels();
            }}
            filter={isTyping ? 'contains' : false}
            status={modelsStatus.loading ? 'loading' : modelsStatus.error ? 'error' : 'idle'}
            required
          >
            <div className="flex items-center gap-1">
              <AutocompleteInput
                spellCheck={false}
                maxLength={MODEL_MAX_LENGTH}
                placeholder={MODEL_PLACEHOLDERS[draft.kind]}
                className="min-w-0 flex-1"
              />
              <AutocompleteTrigger aria-label="Show models" data-variant="ghost" className="size-8 shrink-0 px-0">
                <ChevronDown aria-hidden="true" className="size-4" />
              </AutocompleteTrigger>
            </div>
            <AutocompleteContent className="max-h-72">
              <AutocompleteStatus>
                {modelsStatus.loading ? 'Loading models…' : modelsStatus.error}
              </AutocompleteStatus>
              <AutocompleteEmpty>
                {modelsStatus.loading || modelsStatus.error ? null : 'No matching model. You can still use the ID you typed.'}
              </AutocompleteEmpty>
              <AutocompleteList>
                {modelIds.map((id) => (
                  <AutocompleteItem key={id} value={id} className="font-mono text-sm">
                    {id}
                  </AutocompleteItem>
                ))}
              </AutocompleteList>
            </AutocompleteContent>
          </Autocomplete>
          <FieldDescription>Pick from the provider’s models, or type any model ID.</FieldDescription>
        </Field>

        <Field>
          <FieldLabel>API key</FieldLabel>
          <PasswordInput
            className="flex items-center gap-1"
            value={draft.apiKey}
            onValueChange={(value) => update('apiKey', value)}
          >
            <PasswordInputControl
              spellCheck={false}
              maxLength={API_KEY_MAX_LENGTH}
              placeholder={isEditing ? (keyHint ? `Saved key ends with ${keyHint}` : 'Saved key') : 'Paste your API key'}
              className="min-w-0 flex-1"
            />
            <PasswordInputToggle data-variant="ghost" className="size-8 shrink-0 px-0">
              {({ visible }: { visible: boolean }) =>
                visible ? <EyeOff aria-hidden="true" className="size-4" /> : <Eye aria-hidden="true" className="size-4" />
              }
            </PasswordInputToggle>
          </PasswordInput>
          <FieldDescription>
            {isEditing ? 'Leave blank to keep the saved key.' : 'Encrypted on the server and never shown again.'}
          </FieldDescription>
        </Field>

        <Field className="md:col-span-2">
          <FieldLabel>Base URL</FieldLabel>
          <Input
            type="url"
            inputMode="url"
            spellCheck={false}
            value={draft.baseUrl}
            onChange={(event) => update('baseUrl', event.target.value)}
            placeholder={isCustom ? 'https://router.example.com/v1' : preset.baseUrl}
          />
          <FieldDescription>
            {isCustom
              ? 'The HTTPS address that serves the models endpoint, like https://router.example.com/v1.'
              : 'Keep the default unless you send requests through a proxy or gateway.'}
          </FieldDescription>
        </Field>
      </div>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" data-variant="solid">
          Save and test
        </Button>
      </div>
    </form>
  );
}
