// @vitest-environment happy-dom
//
// Unit tests for frontend/src/lib/components/HeaderBar.svelte
//
// Scope (P0-D upgrade):
//   - provider chip + gear swatch composite button (aria-label="设置")
//   - key-status dot colour (rose=missing, emerald=set) including the
//     MiniMax preset fallback to settings.apiKey
//   - provider stripe colour matches PROVIDER_ACCENT
//   - mini progress capsule (idle hidden, running/completed rendered,
//     completed auto-fades after 5s, showMiniProgress=false suppresses)
//   - 1 / 2 keyboard hint visibility
//   - a11y: aria-label on button, role + aria-value* on progressbar

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/svelte';

import HeaderBar from '../../src/lib/components/HeaderBar.svelte';
import {
  settings,
  resetSettings,
  PROVIDER_ACCENT,
  MODEL_PRESETS,
} from '../../src/lib/stores/settings.svelte';
import { currentTask, resetTask, applySnapshot, applyProgress } from '../../src/lib/stores/task.svelte';
import { t, setLocale } from '../../src/lib/i18n/strings.svelte';

// --- matchMedia stub ---------------------------------------------------------
//
// HeaderBar uses two media queries: `(min-width: 768px)` for the mini-progress
// capsule and `(min-width: 1024px)` for the kbd hint. ThemeToggle uses
// `(prefers-color-scheme: dark)`. The stub keeps a map of media-query strings
// to MQL stubs so each consumer gets the answer it's asking for.

interface MqlStub {
  matches: boolean;
  media: string;
  listeners: Set<(e: MediaQueryListEvent) => void>;
  addEventListener: (t: string, cb: (e: MediaQueryListEvent) => void) => void;
  removeEventListener: (t: string, cb: (e: MediaQueryListEvent) => void) => void;
  addListener: (cb: any) => void;
  removeListener: (cb: any) => void;
  dispatchEvent: () => boolean;
  onchange: null;
}

function installMatchMedia(matchesByQuery: Record<string, boolean>) {
  const all = new Map<string, MqlStub>();
  const make = (media: string): MqlStub => {
    const listeners = new Set<(e: MediaQueryListEvent) => void>();
    const mql: MqlStub = {
      matches: matchesByQuery[media] ?? false,
      media,
      listeners,
      addEventListener: (_t, cb) => {
        listeners.add(cb);
      },
      removeEventListener: (_t, cb) => {
        listeners.delete(cb);
      },
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: () => true,
      onchange: null,
    };
    all.set(media, mql);
    return mql;
  };
  (window as any).matchMedia = vi.fn().mockImplementation((q: string) => make(q));
  return all;
}

beforeEach(() => {
  resetSettings();
  resetTask();
  setLocale('zh-CN');
  // ThemeToggle calls matchMedia('(prefers-color-scheme: dark)') on mount; in
  // happy-dom this returns `false` so the html.dark class never gets applied.
  // HeaderBar needs `(min-width: 768px)` and `(min-width: 1024px)` — default to
  // both false; tests that want the capsule / hint to render set them to true.
  installMatchMedia({
    '(min-width: 768px)': false,
    '(min-width: 1024px)': false,
    '(prefers-color-scheme: dark)': false,
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  delete (window as any).matchMedia;
});

// ---------------------------------------------------------------------------
// 基础渲染
// ---------------------------------------------------------------------------

describe('HeaderBar — basic render', () => {
  it('renders the imgTest logo + wordmark', () => {
    const { container } = render(HeaderBar, { props: { onOpenSettings: vi.fn() } });
    // Logo dot + brand text — exact class shapes are styling concerns.
    expect(container.textContent).toContain('imgTest');
  });

  it('renders ThemeToggle (theme-auto/light/dark buttons exist)', () => {
    render(HeaderBar, { props: { onOpenSettings: vi.fn() } });
    expect(screen.getByRole('button', { name: 'theme-auto' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'theme-light' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'theme-dark' })).toBeTruthy();
  });

  it('renders the provider chip + gear composite button with aria-label="设置"', () => {
    render(HeaderBar, { props: { onOpenSettings: vi.fn() } });
    const btn = screen.getByRole('button', { name: '设置' });
    expect(btn).toBeTruthy();
    // It is a single <button>, not a div wrapping an inner button.
    expect(btn.tagName).toBe('BUTTON');
  });
});

// ---------------------------------------------------------------------------
// Provider chip 密钥状态
// ---------------------------------------------------------------------------

describe('HeaderBar — provider chip key status', () => {
  function dotClass(): string {
    const btn = screen.getByRole('button', { name: '设置' });
    // The key dot is the second <span aria-hidden="true"> child (first is stripe).
    // Find any span containing one of the two key-state classes.
    const dot = btn.querySelector('span.bg-emerald-500, span.bg-rose-500');
    if (!dot) throw new Error('key-status dot not found');
    return dot.className;
  }

  function stripeClass(): string {
    const btn = screen.getByRole('button', { name: '设置' });
    const stripe = btn.querySelector('span.bg-indigo-500, span.bg-violet-500');
    if (!stripe) throw new Error('provider stripe not found');
    return stripe.className;
  }

  it('gpt-image-2 + apiKey="" → key dot is rose (missing)', () => {
    settings.model = 'gpt-image-2';
    settings.apiKey = '';
    render(HeaderBar, { props: { onOpenSettings: vi.fn() } });
    expect(dotClass()).toContain('bg-rose-500');
    expect(dotClass()).not.toContain('bg-emerald-500');
  });

  it('gpt-image-2 + apiKey="sk-test" → key dot is emerald (set)', () => {
    settings.model = 'gpt-image-2';
    settings.apiKey = 'sk-test';
    render(HeaderBar, { props: { onOpenSettings: vi.fn() } });
    expect(dotClass()).toContain('bg-emerald-500');
    expect(dotClass()).not.toContain('bg-rose-500');
  });

  it('MiniMax preset with MiniMaxApiKey empty but apiKey set → falls back to emerald', () => {
    // resolveRequestParams uses MiniMaxApiKey first then apiKey; with MiniMax key
    // empty the fallback chain should report "set" via apiKey.
    const minimax = MODEL_PRESETS.find((p) => p.provider === 'MiniMax');
    if (!minimax) throw new Error('MiniMax preset missing');
    settings.model = minimax.value;
    settings.MiniMaxApiKey = '';
    settings.apiKey = 'sk-fallback';
    render(HeaderBar, { props: { onOpenSettings: vi.fn() } });
    expect(dotClass()).toContain('bg-emerald-500');
  });

  it('MiniMax preset with both keys empty → dot is rose', () => {
    const minimax = MODEL_PRESETS.find((p) => p.provider === 'MiniMax');
    if (!minimax) throw new Error('MiniMax preset missing');
    settings.model = minimax.value;
    settings.MiniMaxApiKey = '';
    settings.apiKey = '';
    render(HeaderBar, { props: { onOpenSettings: vi.fn() } });
    expect(dotClass()).toContain('bg-rose-500');
  });

  it('provider stripe colour matches PROVIDER_ACCENT (openai-compatible → indigo)', () => {
    settings.model = 'gpt-image-2';
    render(HeaderBar, { props: { onOpenSettings: vi.fn() } });
    expect(stripeClass()).toContain(PROVIDER_ACCENT['openai-compatible'].stripe);
  });

  it('provider stripe colour matches PROVIDER_ACCENT (MiniMax → violet)', () => {
    const minimax = MODEL_PRESETS.find((p) => p.provider === 'MiniMax');
    if (!minimax) throw new Error('MiniMax preset missing');
    settings.model = minimax.value;
    render(HeaderBar, { props: { onOpenSettings: vi.fn() } });
    expect(stripeClass()).toContain(PROVIDER_ACCENT['MiniMax'].stripe);
  });

  it('button exposes a localised sr-only status hint that toggles between keySet/keyMissing', () => {
    settings.model = 'gpt-image-2';
    settings.apiKey = '';
    render(HeaderBar, { props: { onOpenSettings: vi.fn() } });
    const btn = screen.getByRole('button', { name: '设置' });
    expect(btn.textContent).toContain(t('header.provider.aria.keyMissing'));
    expect(btn.textContent).not.toContain(t('header.provider.aria.keySet'));

    cleanup();

    settings.apiKey = 'sk-test';
    render(HeaderBar, { props: { onOpenSettings: vi.fn() } });
    const btn2 = screen.getByRole('button', { name: '设置' });
    expect(btn2.textContent).toContain(t('header.provider.aria.keySet'));
  });
});

// ---------------------------------------------------------------------------
// 齿轮按钮 onClick
// ---------------------------------------------------------------------------

describe('HeaderBar — gear button click', () => {
  it('clicking the composite button invokes onOpenSettings', async () => {
    const onOpenSettings = vi.fn();
    render(HeaderBar, { props: { onOpenSettings } });
    await fireEvent.click(screen.getByRole('button', { name: '设置' }));
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
  });

  it('the button keeps aria-label="设置" after settings changes', async () => {
    render(HeaderBar, { props: { onOpenSettings: vi.fn() } });
    settings.apiKey = 'sk-after';
    await waitFor(() => {
      const btn = screen.getByRole('button', { name: '设置' });
      expect(btn.getAttribute('aria-label')).toBe('设置');
    });
  });
});

// ---------------------------------------------------------------------------
// Mini progress 胶囊
// ---------------------------------------------------------------------------

describe('HeaderBar — mini progress capsule', () => {
  function setMdBreak(): void {
    // Reinstall the stub so (min-width: 768px) reports true; (min-width: 1024px)
    // stays false so the kbd hint doesn't interfere with capsule-only tests.
    installMatchMedia({
      '(min-width: 768px)': true,
      '(min-width: 1024px)': false,
      '(prefers-color-scheme: dark)': false,
    });
  }

  it('does not render when status is idle (the initial store value)', () => {
    setMdBreak();
    // currentTask.status starts at 'idle' — no need to touch it.
    render(HeaderBar, { props: { onOpenSettings: vi.fn() } });
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('renders the capsule + progressbar with aria-valuenow / aria-valuemax when running', async () => {
    setMdBreak();
    applySnapshot({ id: 't1', status: 'running', progress: '', results: [], summary: '' });
    applyProgress({ completed: 3, total: 10, current_id: '003' });

    render(HeaderBar, { props: { onOpenSettings: vi.fn() } });

    const status = screen.getByRole('status');
    expect(status.getAttribute('aria-live')).toBe('polite');
    // Label is the localised "running" string.
    expect(status.textContent).toContain(t('header.progress.label.running'));

    const bar = screen.getByRole('progressbar', { name: '任务进度' });
    expect(bar.getAttribute('aria-valuemin')).toBe('0');
    expect(bar.getAttribute('aria-valuemax')).toBe('10');
    expect(bar.getAttribute('aria-valuenow')).toBe('3');
    expect(bar.getAttribute('aria-label')).toBe('任务进度');
  });

  it('renders the "failed" label when status is failed', async () => {
    setMdBreak();
    applySnapshot({ id: 't2', status: 'running', progress: '', results: [], summary: '' });
    applyProgress({ completed: 1, total: 4, current_id: '001' });
    // Flip to failed via the public store API.
    currentTask.status = 'failed';

    render(HeaderBar, { props: { onOpenSettings: vi.fn() } });

    const status = screen.getByRole('status');
    expect(status.textContent).toContain(t('header.progress.label.failed'));
  });

  it('auto-fades the capsule 5s after status flips to completed', async () => {
    setMdBreak();
    vi.useFakeTimers();
    applySnapshot({ id: 't3', status: 'running', progress: '', results: [], summary: '' });
    applyProgress({ completed: 5, total: 5, current_id: '005' });
    currentTask.status = 'completed';

    render(HeaderBar, { props: { onOpenSettings: vi.fn() } });

    // Capsule visible at t=0.
    expect(screen.queryByRole('status')).not.toBeNull();

    // Just before the 5s mark — still visible.
    vi.advanceTimersByTime(4999);
    expect(screen.queryByRole('status')).not.toBeNull();

    // After 5s the timer fires progressFaded=true and the {#if} branch drops.
    vi.advanceTimersByTime(2);
    await waitFor(() => {
      expect(screen.queryByRole('status')).toBeNull();
    });
  });

  it('capsule stays hidden when showMiniProgress={false} even if status=running', () => {
    setMdBreak();
    applySnapshot({ id: 't4', status: 'running', progress: '', results: [], summary: '' });
    applyProgress({ completed: 1, total: 4, current_id: '001' });

    render(HeaderBar, { props: { onOpenSettings: vi.fn(), showMiniProgress: false } });

    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('capsule stays hidden when mdBreak is false even if status=running', () => {
    // Default stub: (min-width: 768px) → false.
    applySnapshot({ id: 't5', status: 'running', progress: '', results: [], summary: '' });
    applyProgress({ completed: 1, total: 4, current_id: '001' });

    render(HeaderBar, { props: { onOpenSettings: vi.fn() } });

    expect(screen.queryByRole('status')).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// 快捷键 hint
// ---------------------------------------------------------------------------

describe('HeaderBar — kbd hint', () => {
  function setLgBreak(): void {
    installMatchMedia({
      '(min-width: 768px)': true,
      '(min-width: 1024px)': true,
      '(prefers-color-scheme: dark)': false,
    });
  }

  it('does not render at default viewport (lgBreak=false)', () => {
    render(HeaderBar, { props: { onOpenSettings: vi.fn() } });
    // The hint text is rendered as `t('header.kbdHint')`; in the default
    // zh-CN locale that's "1 / 2 切换视图". With lgBreak=false the {#if} block
    // is skipped so the string should not appear in the rendered output.
    expect(document.body.textContent).not.toContain(t('header.kbdHint'));
  });

  it('renders the localised hint at ≥ lg viewport', () => {
    setLgBreak();
    render(HeaderBar, { props: { onOpenSettings: vi.fn() } });
    expect(screen.getByText(t('header.kbdHint'))).toBeTruthy();
  });

  it('hint text has the "hidden lg:inline-flex" responsive classes', () => {
    setLgBreak();
    render(HeaderBar, { props: { onOpenSettings: vi.fn() } });
    const hint = screen.getByText(t('header.kbdHint'));
    // The hint is the closest <span> wrapping the text. testing-library's
    // getByText walks down to the lowest text node, so we look at the parent.
    const span = hint.closest('span');
    expect(span).toBeTruthy();
    expect(span!.className).toContain('hidden');
    expect(span!.className).toContain('lg:inline-flex');
  });
});

// ---------------------------------------------------------------------------
// i18n — pin both locales for the new keys
// ---------------------------------------------------------------------------

describe('HeaderBar — i18n keys exist in both locales', () => {
  it('header.progress.label.running in zh-CN and en-US', () => {
    expect(t('header.progress.label.running', 'zh-CN')).toBe('正在生成');
    expect(t('header.progress.label.running', 'en-US')).toBe('Generating');
  });

  it('header.progress.label.completed in zh-CN and en-US', () => {
    expect(t('header.progress.label.completed', 'zh-CN')).toBe('已完成');
    expect(t('header.progress.label.completed', 'en-US')).toBe('Done');
  });

  it('header.progress.label.failed in zh-CN and en-US', () => {
    expect(t('header.progress.label.failed', 'zh-CN')).toBe('生成失败');
    expect(t('header.progress.label.failed', 'en-US')).toBe('Failed');
  });

  it('header.progress.label.paused in zh-CN and en-US', () => {
    expect(t('header.progress.label.paused', 'zh-CN')).toBe('已暂停');
    expect(t('header.progress.label.paused', 'en-US')).toBe('Paused');
  });

  it('header.progress.unit in zh-CN and en-US', () => {
    expect(t('header.progress.unit', 'zh-CN')).toBe('项');
    expect(t('header.progress.unit', 'en-US')).toBe('items');
  });

  it('header.provider.aria.keySet in zh-CN and en-US', () => {
    expect(t('header.provider.aria.keySet', 'zh-CN')).toBe('已配置');
    expect(t('header.provider.aria.keySet', 'en-US')).toBe('Configured');
  });

  it('header.provider.aria.keyMissing in zh-CN and en-US', () => {
    expect(t('header.provider.aria.keyMissing', 'zh-CN')).toBe('未配置密钥，点击打开设置');
    expect(t('header.provider.aria.keyMissing', 'en-US')).toBe('No API key. Click to open settings.');
  });

  it('header.kbdHint in zh-CN and en-US', () => {
    expect(t('header.kbdHint', 'zh-CN')).toBe('1 / 2 切换视图');
    expect(t('header.kbdHint', 'en-US')).toBe('1 / 2 switch view');
  });
});