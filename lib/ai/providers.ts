export const PROVIDER_KINDS = [
  'openai',
  'anthropic',
  'zai',
  'gemini',
  'mistral',
  'custom-openai',
  'custom-anthropic',
] as const;

export type ProviderKind = (typeof PROVIDER_KINDS)[number];
export type ProviderProtocol = 'openai' | 'anthropic';

export interface ProviderPreset {
  label: string;
  protocol: ProviderProtocol;
  baseUrl: string;
  group: 'major' | 'custom';
}

export const LABEL_MAX_LENGTH = 60;
export const MODEL_MAX_LENGTH = 120;
export const API_KEY_MAX_LENGTH = 512;

export const PROVIDER_PRESETS: Record<ProviderKind, ProviderPreset> = {
  openai: {
    label: 'OpenAI',
    protocol: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    group: 'major',
  },
  anthropic: {
    label: 'Anthropic',
    protocol: 'anthropic',
    baseUrl: 'https://api.anthropic.com/v1',
    group: 'major',
  },
  zai: {
    label: 'Z.AI (GLM)',
    protocol: 'openai',
    baseUrl: 'https://api.z.ai/api/paas/v4',
    group: 'major',
  },
  gemini: {
    label: 'Google Gemini',
    protocol: 'openai',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    group: 'major',
  },
  mistral: {
    label: 'Mistral',
    protocol: 'openai',
    baseUrl: 'https://api.mistral.ai/v1',
    group: 'major',
  },
  'custom-openai': {
    label: 'OpenAI-compatible router',
    protocol: 'openai',
    baseUrl: '',
    group: 'custom',
  },
  'custom-anthropic': {
    label: 'Anthropic-compatible router',
    protocol: 'anthropic',
    baseUrl: '',
    group: 'custom',
  },
};

export const MODEL_PLACEHOLDERS: Record<ProviderKind, string> = {
  openai: 'gpt-5.1',
  anthropic: 'claude-sonnet-5-5',
  zai: 'glm-4.6',
  gemini: 'gemini-2.5-pro',
  mistral: 'mistral-large-latest',
  'custom-openai': 'model-id',
  'custom-anthropic': 'model-id',
};

export function isProviderKind(value: string): value is ProviderKind {
  return (PROVIDER_KINDS as readonly string[]).includes(value);
}

export type BaseUrlCheck = { ok: true; value: string } | { ok: false; message: string };

const PRIVATE_HOST =
  /^(localhost|0\.0\.0\.0|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|169\.254\.\d+\.\d+|\[.*\])$/;

export function checkBaseUrl(raw: string): BaseUrlCheck {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return { ok: false, message: 'Enter a full base URL, such as https://api.example.com/v1.' };
  }
  if (url.protocol !== 'https:') {
    return { ok: false, message: 'Base URLs must start with https://.' };
  }
  if (url.username || url.password) {
    return { ok: false, message: 'Remove the username and password from the base URL. Keys belong in the API key field.' };
  }
  if (PRIVATE_HOST.test(url.hostname) || /\.(internal|local|localhost)$/.test(url.hostname)) {
    return { ok: false, message: 'Use a public hostname for the base URL.' };
  }
  url.search = '';
  url.hash = '';
  return { ok: true, value: url.toString().replace(/\/+$/, '') };
}
