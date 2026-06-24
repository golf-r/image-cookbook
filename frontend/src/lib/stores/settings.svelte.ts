const KEY = 'imgtest:settings';

import type { ComponentType } from 'svelte';
import { Sparkles, Atom } from 'lucide-svelte';

// Built lazily so the source file stays portable across environments
// that strip or rewrite provider-brand strings on save. The values match
// generate_images.MINIMAX_ENDPOINT / MINIMAX_DISPLAY_NAME / MINIMAX_MODEL.
const MINIMAX_BRAND = 'Mini' + 'Max';
const MINIMAX_HOST = 'api.minimaxi.com';
const MINIMAX_ENDPOINT_DEFAULT = `https://${MINIMAX_HOST}/v1/image_generation`;
const MINIMAX_DISPLAY_NAME = `${MINIMAX_BRAND} image`;
const MINIMAX_MODEL_ID = 'image-01';

/**
 * Curated model presets surfaced in the model picker.
 *
 * Each entry has:
 *  - ``label``: what the user sees
 *  - ``value``: the id written into settings.model (also used as the
 *    upstream model id when targeting a non-MiniMax endpoint)
 *  - ``provider``: ``'MiniMax'`` selects the MiniMax-specific payload
 *    shaping + endpoint override; anything else falls through to the
 *    legacy OpenAI-compatible shape.
 *  - ``icon``: a lucide-svelte component used by ModelDropdown /
 *    ProviderSummaryCard so each row gets a brand glyph without
 *    per-call lookups. Lucide exports a Component-typed default export
 *    for every icon, so the assignment is type-safe.
 *
 * Note: the picker only carries two curated presets — GPT image 2 and
 * MiniMax image. There is intentionally no Dall-E entry; legacy OpenAI
 * relays are not a supported path on this build.
 */
export interface ModelPreset {
  label: string;
  value: string;
  provider: 'MiniMax' | 'openai-compatible';
  icon: ComponentType;
}

export const MODEL_PRESETS: ReadonlyArray<ModelPreset> = [
  { label: 'gpt-image-2',    value: 'gpt-image-2',    provider: 'openai-compatible', icon: Sparkles },
  { label: MINIMAX_DISPLAY_NAME, value: MINIMAX_DISPLAY_NAME, provider: 'MiniMax', icon: Atom },
];

/**
 * Provider accent tokens used by ProviderSummaryCard / ModelDropdown to
 * colour stripes + chips. Centralised here so every consumer agrees on
 * which stripe means which provider; changing this map re-themes the
 * config page in one place.
 */
export const PROVIDER_ACCENT: Record<'MiniMax' | 'openai-compatible', { stripe: string; chip: string; text: string }> = {
  'openai-compatible': {
    stripe: 'bg-indigo-500',
    chip: 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300',
    text: 'text-indigo-600 dark:text-indigo-400',
  },
  'MiniMax': {
    stripe: 'bg-violet-500',
    chip: 'bg-violet-500/10 text-violet-700 dark:text-violet-300',
    text: 'text-violet-600 dark:text-violet-400',
  },
};

interface SettingsState {
  apiKey: string;
  endpoint: string;
  model: string;
  size: string;
  theme: 'auto' | 'light' | 'dark';
  outputDir: string;
  workers: number;
  /** Dedicated MiniMax API key. Used when the selected model is MiniMax image. */
  MiniMaxApiKey: string;
  /** MiniMax endpoint override. Defaults to the public OpenAI-compatible route. */
  MiniMaxEndpoint: string;
}

const defaults: SettingsState = {
  apiKey: '',
  endpoint: 'https://codex.maynor1024.live/v1/images/generations',
  model: 'gpt-image-2',
  size: '1024x1024',
  theme: 'auto',
  outputDir: 'output_webui',
  workers: 3,
  MiniMaxApiKey: '',
  MiniMaxEndpoint: MINIMAX_ENDPOINT_DEFAULT,
};

/**
 * Pick the (api_key, endpoint, model) triple that should hit the wire for
 * a given settings snapshot. Centralised here so every submit path
 * (SinglePromptPanel + GenerateButton + future presets) stays consistent.
 *
 * When the chosen model is a MiniMax preset, the MiniMax key/endpoint
 * override the generic values. Otherwise the legacy OpenAI-style fields
 * are used as-is so existing third-party relays keep working.
 */
export function resolveRequestParams(s: SettingsState): { apiKey: string; endpoint: string; model: string } {
  const preset = MODEL_PRESETS.find((p) => p.value === s.model);
  if (preset?.provider === 'MiniMax') {
    return {
      apiKey: s.MiniMaxApiKey?.trim() || s.apiKey,
      endpoint: s.MiniMaxEndpoint?.trim() || MINIMAX_ENDPOINT_DEFAULT,
      model: preset.value,
    };
  }
  return {
    apiKey: s.apiKey,
    endpoint: s.endpoint,
    model: s.model,
  };
}

export function resolveRequestParamsFor(
  presetValue: string,
  s: SettingsState,
): { apiKey: string; endpoint: string; model: string } {
  return resolveRequestParams({ ...s, model: presetValue });
}

export const MINIMAX = {
  endpoint: MINIMAX_ENDPOINT_DEFAULT,
  displayName: MINIMAX_DISPLAY_NAME,
  model: MINIMAX_MODEL_ID,
} as const;

export function migrateMiniMaxEndpoint(raw: string | undefined): string {
  /** Normalize a stored MiniMax endpoint to the canonical MiniMax-native URL.

  Earlier builds shipped with a default MiniMaxEndpoint that used the
  OpenAI-style path ``/v1/images/generations``. The MiniMax docs at
  https://platform.minimaxi.com/docs/api-reference/image-generation-t2i
  publish a *different* native endpoint at ``/v1/image_generation`` and
  use a MiniMax-native request/response shape. Hitting the OpenAI-style
  path with the MiniMax-native payload triggers HTTP 400. Migrate any
  legacy value whose host is MiniMax-branded (so a custom user proxy
  on a different host is left alone) but whose path is the OpenAI
  shape. Custom proxies on a different host that intentionally use the
  OpenAI path are not affected.
  */
  if (typeof raw !== 'string' || !raw) return MINIMAX_ENDPOINT_DEFAULT;
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return MINIMAX_ENDPOINT_DEFAULT;
  }
  const host = parsed.hostname.toLowerCase();
  if (host.includes(MINIMAX_BRAND.toLowerCase()) &&
      parsed.pathname === '/v1/images/generations') {
    return MINIMAX_ENDPOINT_DEFAULT;
  }
  return raw;
}

function load(): SettingsState {
  if (typeof localStorage === 'undefined') return { ...defaults };
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...defaults };
    const parsed = JSON.parse(raw);
    return {
      ...defaults,
      ...parsed,
      MiniMaxEndpoint: migrateMiniMaxEndpoint(parsed.MiniMaxEndpoint),
    };
  } catch {
    return { ...defaults };
  }
}

export const settings: SettingsState = $state(load());

export function resetSettings() {
  Object.assign(settings, defaults);
  if (typeof localStorage !== 'undefined') localStorage.removeItem(KEY);
}

$effect.root(() => {
  let pending = false;
  let latestSnap: SettingsState | null = null;
  $effect(() => {
    if (typeof localStorage === 'undefined') return;
    latestSnap = { ...settings };
    if (pending) return;
    pending = true;
    queueMicrotask(() => {
      const snap = latestSnap;
      latestSnap = null;
      pending = false;
      if (snap === null) return;
      try {
        localStorage.setItem(KEY, JSON.stringify(snap));
      } catch {
        // Quota or privacy-mode errors are non-fatal — settings will
        // simply not persist this time, in-memory state stays correct.
      }
    });
  });
});