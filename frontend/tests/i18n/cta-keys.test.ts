// @vitest-environment happy-dom
//
// Unit tests for frontend/src/lib/i18n/strings.svelte.ts
//
// Scope: P0-B introduced a vars-aware `t(key, locale?, vars?)` signature
// and 8 new keys for the CTA disabled-reason chips. These tests pin the
// interpolation contract in BOTH locales (zh-CN and en-US) so that
// future copy edits keep producing the expected user-facing strings.

import { describe, it, expect, beforeEach } from 'vitest';
import { t, setLocale } from '../../src/lib/i18n/strings.svelte';

beforeEach(() => {
  // Reset locale between tests so we always start from a known state.
  setLocale('zh-CN');
});

describe('t() — CTA disabled-reason chip interpolation', () => {
  it('substitutes {reason} in zh-CN for the single-prompt CTA chip', () => {
    expect(
      t('singlePrompt.btn.disabled', 'zh-CN', {
        reason: t('singlePrompt.btn.reason.noPrompt', 'zh-CN'),
      }),
    ).toBe('请先输入提示词');
  });

  it('substitutes {reason} in en-US for the single-prompt CTA chip', () => {
    expect(
      t('singlePrompt.btn.disabled', 'en-US', {
        reason: t('singlePrompt.btn.reason.noPrompt', 'en-US'),
      }),
    ).toBe('Please type a prompt first');
  });

  it('substitutes {reason} in zh-CN for the batch CTA chip', () => {
    expect(
      t('generate.disabled', 'zh-CN', {
        reason: t('generate.disabled.reason.noPrompts', 'zh-CN'),
      }),
    ).toBe('请先上传 prompts.json');
  });

  it('substitutes {reason} in en-US for the batch CTA chip', () => {
    expect(
      t('generate.disabled', 'en-US', {
        reason: t('generate.disabled.reason.noPrompts', 'en-US'),
      }),
    ).toBe('Please upload prompts.json first');
  });
});

describe('t() — vars fallback behaviour', () => {
  it('leaves the {reason} placeholder literal when vars is omitted (no throw)', () => {
    // No `vars` argument — the chip string ships with the raw token so
    // the bug surfaces visibly in the UI rather than being swallowed.
    expect(t('singlePrompt.btn.disabled', 'zh-CN')).toBe('请先{reason}');
    expect(t('generate.disabled', 'en-US')).toBe('Please {reason} first');
  });

  it('leaves a placeholder literal when only SOME vars are provided', () => {
    // `reason` not in the map → stays as `{reason}`; the other var
    // (not present in this template) is irrelevant.
    expect(t('singlePrompt.btn.disabled', 'zh-CN', {})).toBe('请先{reason}');
  });
});

describe('t() — locale handling', () => {
  it('honours the explicit locale argument over the module-level current', () => {
    setLocale('zh-CN');
    // Ask for en-US explicitly.
    expect(
      t('singlePrompt.btn.idle', 'en-US'),
    ).toBe('Generate');
    // Module-level current is unchanged.
    expect(
      t('singlePrompt.btn.idle'),
    ).toBe('生成');
  });

  it('falls back to the key itself when both locales are missing (defensive)', () => {
    expect(t('definitely.not.a.real.key', 'zh-CN')).toBe('definitely.not.a.real.key');
    expect(t('definitely.not.a.real.key', 'en-US')).toBe('definitely.not.a.real.key');
  });
});