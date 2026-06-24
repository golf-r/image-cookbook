// @vitest-environment happy-dom
//
// App-level smoke test for the single-mode layout (post-P0-C flatten +
// post-reference-feature removal).
//
// The config section is now a single full-width ConfigPanel (no
// ReferencePanel sibling, no md:grid-cols-2 wrapper around two
// panels). This test pins:
//   - no <details> element remains anywhere in single mode
//   - ConfigPanel is rendered standalone
//   - no "高级设置" legacy collapse string appears
//   - the legacy "配置区" / "Configuration" section eyebrow still renders
//     at the top of the config (kept for back-compat with users who
//     expect a section label above the panel)

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/svelte';

const refreshGalleryMock = vi.fn();
const submitGenerateSingleMock = vi.fn();
let wsHandler: ((msg: any) => void) | null = null;
const openTaskSocketMock = vi.fn((taskId: string, handlers: { onMessage: (msg: any) => void }) => {
  wsHandler = handlers.onMessage;
  return vi.fn();
});

vi.mock('../../src/lib/api/gallery', () => ({
  refreshGallery: (outDir: string) => refreshGalleryMock(outDir),
}));

vi.mock('../../src/lib/api/tasks', () => ({
  submitGenerateSingle: (payload: any) => submitGenerateSingleMock(payload),
  submitGenerate: vi.fn(),
}));

vi.mock('../../src/lib/api/templates', () => ({
  fetchPromptTemplates: vi.fn().mockResolvedValue({ items: [], categories: [] }),
}));

vi.mock('../../src/lib/api/ws', () => ({
  openTaskSocket: (taskId: string, handlers: { onMessage: (msg: any) => void }) =>
    openTaskSocketMock(taskId, handlers),
}));

import App from '../../src/App.svelte';
import { settings, resetSettings } from '../../src/lib/stores/settings.svelte';
import { resetTask } from '../../src/lib/stores/task.svelte';
import { setLocale } from '../../src/lib/i18n/strings.svelte';
import { setGallery } from '../../src/lib/stores/gallery.svelte';

beforeEach(() => {
  resetSettings();
  resetTask();
  setGallery({ images: [], summary: '' });
  settings.apiKey = 'sk-test';
  // Make the output dir hint distinctive so we can assert it shows up.
  settings.outputDir = 'output_webui';
  wsHandler = null;
  refreshGalleryMock.mockReset();
  submitGenerateSingleMock.mockReset();
  openTaskSocketMock.mockClear();
  (globalThis as any).fetch = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ items: [] }),
  });
  // Default to zh-CN; individual tests flip when needed.
  setLocale('zh-CN');
});

afterEach(() => cleanup());

describe('App — single mode layout', () => {
  it('does NOT render any <details> element in single mode', () => {
    const { container } = render(App);
    // The single-mode tree starts with `mode === 'single'` by default.
    // Whatever the active tab, the create-tab single-mode branch must
    // not contain a <details> wrapper. The legacy "高级设置" collapse
    // was removed entirely.
    const details = container.querySelectorAll('details');
    expect(details.length).toBe(0);
  });

  it('does NOT render a standalone ConfigPanel in single mode (commit 2 of reference-industry refinement)', () => {
    // Single mode used to render a full-width ConfigPanel below the
    // prompt card. The reference screenshots show a single-input
    // composition, so ConfigPanel was dropped from single mode — the
    // only remaining surface is an inline output-dir popover in the
    // prompt card's top bar. Batch mode still renders ConfigPanel.
    const { container } = render(App);

    // ConfigPanel's visible label is its <h2> 配置 — it MUST NOT appear
    // in single mode anymore (ProviderSummaryCard inside ConfigPanel
    // also renders "配置" as a section header, so we assert via the
    // heading role to be precise).
    expect(screen.queryByRole('heading', { name: '配置' })).toBeNull();

    // The picker button is no longer rendered as a top-level control
    // in single mode. It now lives inside the bottom-hint popover.
    expect(container.querySelector('button[aria-label="选择目录"]')).toBeNull();

    // The legacy ReferencePanel is gone — no "参考图" heading anywhere.
    expect(screen.queryByRole('heading', { name: '参考图' })).toBeNull();

    // The reference-mode "参考图 一致性" toggle is also gone.
    expect(screen.queryByRole('switch', { name: '启用参考图一致性' })).toBeNull();
  });

  it('exposes the output-dir popover trigger in the prompt card top bar', () => {
    // The single-mode prompt card's top bar hosts a button labelled
    // "更改输出目录". Clicking it opens the popover. (Was a bottom-hint
    // line before — moved up so the active dir is visible before typing.)
    render(App);
    const trigger = screen.getByRole('button', { name: '更改输出目录' });
    expect(trigger).toBeTruthy();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });

  it('opens the output-dir popover (with OutputDirPicker inside) when the top-bar trigger is clicked', async () => {
    // The popover contains the input bound to settings.outputDir, the
    // picker button, and (when presets are loaded) the preset chips.
    // We assert the popover + its input are present after the click.
    render(App);
    const trigger = screen.getByRole('button', { name: '更改输出目录' });
    await fireEvent.click(trigger);

    // aria-expanded flips.
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    // Popover with role=dialog + aria-label appears.
    const popover = await screen.findByRole('dialog', { name: '输出目录设置' });
    expect(popover).toBeTruthy();
    // The input inside the popover carries the current outputDir value.
    const dirInput = popover.querySelector('input[placeholder="output_webui"]') as HTMLInputElement;
    expect(dirInput).toBeTruthy();
  });

  it('does not render the embedded Gallery empty-state "去创作" CTA on the create tab', () => {
    // The single-mode create tab already IS the creation surface. Showing
    // the Gallery empty state's "去创作" button here is self-referential
    // chrome that makes the page feel stitched together. The full Gallery
    // tab still receives onCreate and keeps its empty-state CTA.
    render(App);
    expect(screen.queryByRole('button', { name: '前往创作面板' })).toBeNull();
  });

  it('does not leave the legacy "高级设置" heading anywhere in single mode', () => {
    const { container } = render(App);
    // The old collapse's <summary> carried this string — its removal is
    // the whole point of P0-C. No summary/heading/text node should
    // contain it.
    expect(container.textContent || '').not.toMatch(/高级设置/);
  });

  it('renders a model combobox in the create tab\'s single-mode toolbar (ModelDropdown variant=toolbar)', () => {
    // The single-mode prompt card now carries a compact ModelDropdown
    // in its toolbar (variant='toolbar'). The popover exposes the
    // presets + a "前往设置" link that funnels to SettingsDialog via
    // onOpenSettings. Endpoint + key config still live in SettingsDialog;
    // the toolbar picker is the only model-selection surface in single
    // mode (the legacy ConfigPanel + ProviderSummaryCard was already
    // removed from single mode in P0-C).
    render(App);
    const trigger = screen.getByRole('combobox', { name: '模型' });
    expect(trigger).toBeTruthy();
    expect(trigger.textContent).toContain('gpt-image-2');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });

  it('on the Gallery tab, the "← 创作" back link returns to the create tab', async () => {
    // Regression: Sidebar is mobile-only (md:hidden), and the
    // Gallery's empty-state "去创作" CTA disappears once images
    // exist, so on a populated gallery the user had no visible
    // way back. App.svelte now renders a "← 创作" link in the
    // gallery tab's section header.
    setGallery({
      images: [{ name: 'recent.png', url: '/api/images/recent.png', mtime: 1 }],
      summary: '',
    });
    render(App);
    // Switch to the gallery tab via the keyboard shortcut bound in
    // App.svelte (`2` selects the gallery tab). The previous test
    // entry point — the "查看全部" link in the (now removed)
    // RecentWorksStrip — is no longer available.
    fireEvent.keyDown(window, { key: '2' });
    // Sanity: we're on the gallery tab.
    expect(
      await screen.findByRole('heading', { name: '画廊', level: 1 }),
    ).toBeTruthy();

    // Click the back link.
    await fireEvent.click(screen.getByRole('button', { name: /返回创作面板/ }));

    // We're back on the create tab — the App-level h1 "画廊" is gone.
    expect(
      screen.queryByRole('heading', { name: '画廊', level: 1 }),
    ).toBeNull();
  });
});