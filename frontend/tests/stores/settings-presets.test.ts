// @vitest-environment happy-dom
//
// Unit tests for MODEL_PRESETS / resolveRequestParamsFor / PROVIDER_ACCENT
// in the settings store.

import { describe, it, expect, beforeEach } from 'vitest';
import {
  MODEL_PRESETS,
  resolveRequestParamsFor,
  PROVIDER_ACCENT,
  settings,
  resetSettings,
  MINIMAX,
  migrateMiniMaxEndpoint,
} from '../../src/lib/stores/settings.svelte';

beforeEach(() => {
  resetSettings();
  settings.apiKey = 'sk-test-openai';
  settings.MiniMaxApiKey = 'sk-test-minimax';
  settings.endpoint = 'https://example.com/v1/images/generations';
  settings.MiniMaxEndpoint = 'https://example.minimax/v1/images/generations';
});

describe('MODEL_PRESETS', () => {
  it('is a read-only array of length 2 with the expected values', () => {
    expect(MODEL_PRESETS).toHaveLength(2);
    const values = MODEL_PRESETS.map((p) => p.value);
    expect(values).toEqual(['gpt-image-2', 'MiniMax image']);
  });

  it('every preset has an icon component', () => {
    for (const preset of MODEL_PRESETS) {
      expect(preset.icon).toBeTruthy();
      expect(typeof preset.icon).toBe('function');
    }
  });

  it('classifies MiniMax image as the MiniMax provider and gpt-image-2 as openai-compatible', () => {
    const byValue = Object.fromEntries(MODEL_PRESETS.map((p) => [p.value, p.provider]));
    expect(byValue['gpt-image-2']).toBe('openai-compatible');
    expect(byValue['MiniMax image']).toBe('MiniMax');
  });
});

describe('resolveRequestParamsFor', () => {
  it('returns the openai-style endpoint + apiKey + model for gpt-image-2', () => {
    const out = resolveRequestParamsFor('gpt-image-2', settings);
    expect(out).toEqual({
      endpoint: settings.endpoint,
      apiKey: 'sk-test-openai',
      model: 'gpt-image-2',
    });
  });

  it('returns MiniMax endpoint + MiniMax key for the MiniMax image preset', () => {
    const out = resolveRequestParamsFor('MiniMax image', settings);
    expect(out).toEqual({
      endpoint: settings.MiniMaxEndpoint,
      apiKey: 'sk-test-minimax',
      model: 'MiniMax image',
    });
  });

  it('falls back to the openai apiKey when MiniMaxApiKey is empty', () => {
    settings.MiniMaxApiKey = '';
    const out = resolveRequestParamsFor('MiniMax image', settings);
    expect(out.apiKey).toBe('sk-test-openai');
  });

  it('falls back to the public MiniMax endpoint default when MiniMaxEndpoint is empty', () => {
    settings.MiniMaxEndpoint = '';
    const out = resolveRequestParamsFor('MiniMax image', settings);
    expect(out.endpoint).toBe(MINIMAX.endpoint);
  });

  it('does not mutate the settings snapshot passed in', () => {
    const snapshot = JSON.parse(JSON.stringify(settings)) as typeof settings;
    const before = JSON.stringify(snapshot);
    resolveRequestParamsFor('MiniMax image', snapshot);
    expect(JSON.stringify(snapshot)).toBe(before);
  });

  it('does not mutate the live settings store', () => {
    const beforeModel = settings.model;
    resolveRequestParamsFor('MiniMax image', settings);
    expect(settings.model).toBe(beforeModel);
  });
});

describe('PROVIDER_ACCENT', () => {
  it('is keyed by both provider ids', () => {
    expect(PROVIDER_ACCENT['MiniMax']).toBeTruthy();
    expect(PROVIDER_ACCENT['openai-compatible']).toBeTruthy();
  });

  it('every entry has non-empty stripe / chip / text fields', () => {
    for (const provider of ['MiniMax', 'openai-compatible'] as const) {
      const accent = PROVIDER_ACCENT[provider];
      expect(accent.stripe.length).toBeGreaterThan(0);
      expect(accent.chip.length).toBeGreaterThan(0);
      expect(accent.text.length).toBeGreaterThan(0);
    }
  });

  it('uses different stripe colours for the two providers', () => {
    expect(PROVIDER_ACCENT['MiniMax'].stripe).not.toBe(PROVIDER_ACCENT['openai-compatible'].stripe);
  });
});

describe('migrateMiniMaxEndpoint', () => {
  it('rewrites a MiniMax-branded host with the OpenAI path to the canonical MiniMax-native URL (HTTP 400 regression)', () => {
    // The pre-docs build defaulted to https://api.MiniMax.chat/v1/images/generations
    // (the OpenAI-compatible proxy). After the docs alignment the resolver
    // sends a MiniMax-native payload to whichever URL is configured; hitting
    // an OpenAI-style path with that payload returns HTTP 400. Migration
    // auto-corrects the stored value so the user doesn't have to manually
    // edit the settings field.
    const stale = 'https://api.MiniMax.chat/v1/images/generations';
    expect(migrateMiniMaxEndpoint(stale)).toBe(MINIMAX.endpoint);
  });

  it('is case-insensitive on the host', () => {
    expect(migrateMiniMaxEndpoint('HTTPS://API.MINIMAXI.CHAT/v1/images/generations'))
      .toBe(MINIMAX.endpoint);
  });

  it('leaves a custom proxy that uses the OpenAI path on a non-MiniMax host alone', () => {
    // The migration only fires for MiniMax-branded hosts. A user who
    // intentionally points MiniMaxEndpoint at a custom OpenAI-compatible
    // proxy should not have their value rewritten.
    const custom = 'https://my-proxy.example.com/v1/images/generations';
    expect(migrateMiniMaxEndpoint(custom)).toBe(custom);
  });

  it('leaves a MiniMax-native path alone (canonical value passes through)', () => {
    expect(migrateMiniMaxEndpoint(MINIMAX.endpoint)).toBe(MINIMAX.endpoint);
  });

  it('returns the default for empty / undefined / malformed values', () => {
    expect(migrateMiniMaxEndpoint(undefined)).toBe(MINIMAX.endpoint);
    expect(migrateMiniMaxEndpoint('')).toBe(MINIMAX.endpoint);
    expect(migrateMiniMaxEndpoint('not a url')).toBe(MINIMAX.endpoint);
  });
});