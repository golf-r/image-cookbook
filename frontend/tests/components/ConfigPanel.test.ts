// @vitest-environment happy-dom
//
// Unit tests for frontend/src/lib/components/ConfigPanel.svelte
//
// Scope:
// - render happy path with default settings (mode defaults to 'batch')
// - model is selected via the embedded ProviderSummaryCard rows
//   (no separate ModelDropdown — the user sees the model and its key
//   status in one place)
// - NO size <select> is rendered — the size chip row inside the prompt
//   panel owns that control. Having two size controls made it ambiguous
//   which one was live.
// - mode='single' hides the 并发 (workers) input — a single-image
//   request has no concurrency to tune
// - directory picker invokes window.showDirectoryPicker AND validates the
//   chosen folder name against path-traversal / illegal characters
//   (this is a SECURITY-critical path — `..` and reserved chars must be
//   rejected before they're written into settings.outputDir)
// - ProviderSummaryCard renders with the available presets

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/svelte';

import ConfigPanel from '../../src/lib/components/ConfigPanel.svelte';
import { settings, resetSettings } from '../../src/lib/stores/settings.svelte';

beforeEach(() => {
  resetSettings();
  (globalThis as any).fetch = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ items: [] }),
  });
});

afterEach(() => {
  cleanup();
  delete (window as any).showDirectoryPicker;
});

describe('ConfigPanel — render happy path', () => {
  it('renders outputDir + workers fields in batch mode (model is in ProviderSummaryCard)', () => {
    render(ConfigPanel);

    // No standalone model combobox anymore — selection moved into the
    // provider summary rows.
    expect(screen.queryByRole('combobox', { name: '模型' })).toBeNull();

    // Output dir input
    const outDirInput = screen.getByPlaceholderText('output_webui') as HTMLInputElement;
    expect(outDirInput.value).toBe('output_webui');

    // Workers number input — visible by default (mode='batch').
    const workers = screen.getByDisplayValue('3') as HTMLInputElement;
    expect(workers.type).toBe('number');
  });

  it('does NOT render a size <select> — the chip row inside the prompt panel owns size', () => {
    const { container } = render(ConfigPanel);
    // No select element should be left in the config panel. The only
    // remaining <select>-y thing would be a stray ModelDropdown, but
    // the model moved to ProviderSummaryCard too. So: zero selects.
    const selects = container.querySelectorAll('select');
    expect(selects.length).toBe(0);
    // And the 尺寸 label that used to ride above the <select> is also gone.
    expect(screen.queryByText('尺寸')).toBeNull();
  });

  it('renders the always-visible provider summary region', () => {
    render(ConfigPanel);
    expect(screen.getByRole('region', { name: /当前可用 provider/i })).toBeTruthy();
    expect(screen.getByText('当前可用 provider')).toBeTruthy();
  });
});

describe('ConfigPanel — mode-driven visibility', () => {
  it('hides the 并发 (workers) field in single mode', () => {
    // No concurrency to tune for a single image; showing the input was
    // just noise.
    render(ConfigPanel, { mode: 'single' });
    expect(screen.queryByDisplayValue('3')).toBeNull();
    expect(screen.queryByText('并发')).toBeNull();
  });

  it('keeps the 并发 (workers) field in batch mode', () => {
    render(ConfigPanel, { mode: 'batch' });
    const workers = screen.getByDisplayValue('3') as HTMLInputElement;
    expect(workers.type).toBe('number');
  });
});

describe('ConfigPanel — store binding', () => {
  it('clicking the gpt-image-2 row in ProviderSummaryCard sets settings.model', async () => {
    render(ConfigPanel);
    // The summary card exposes a button per preset labelled "选择 X 模型".
    const gptRow = screen.getByRole('button', { name: /选择 gpt-image-2 模型/ });
    await fireEvent.click(gptRow);
    expect(settings.model).toBe('gpt-image-2');
  });

  it('clicking the MiniMax image row in ProviderSummaryCard sets settings.model', async () => {
    render(ConfigPanel);
    const MiniMaxRow = screen.getByRole('button', { name: /选择 MiniMax image 模型/ });
    await fireEvent.click(MiniMaxRow);
    expect(settings.model).toBe('MiniMax image');
    // Region is still rendered.
    expect(screen.getByRole('region', { name: /当前可用 provider/i })).toBeTruthy();
  });

  it('clicking a preset chip sets settings.outputDir', async () => {
    (globalThis as any).fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ items: [{ path: 'output_webui/foo', label: 'foo', exists: true }] }),
    });

    render(ConfigPanel);

    const chip = await screen.findByRole('button', { name: 'output_webui/foo' });
    await fireEvent.click(chip);
    expect(settings.outputDir).toBe('output_webui/foo');
  });
});

describe('ConfigPanel — directory picker (security)', () => {
  it('a valid folder name from showDirectoryPicker is written verbatim to settings.outputDir', async () => {
    // The picked folder name is used as-is (no `output_webui/${name}`
    // rewrite). The setting should match exactly what the user chose.
    (window as any).showDirectoryPicker = vi.fn().mockResolvedValue({ name: 'myproject' });

    render(ConfigPanel);
    const pickBtn = screen.getByRole('button', { name: '选择目录' });
    await fireEvent.click(pickBtn);

    await waitFor(() => {
      expect(settings.outputDir).toBe('myproject');
    });
  });

  it('rejects folder names containing ".." (path traversal guard)', async () => {
    (window as any).showDirectoryPicker = vi.fn().mockResolvedValue({ name: '..evil' });

    render(ConfigPanel);
    const pickBtn = screen.getByRole('button', { name: '选择目录' });
    await fireEvent.click(pickBtn);

    // The default value is left untouched when the pick is rejected.
    expect(settings.outputDir).toBe('output_webui');
    expect(await screen.findByText(/包含非法字符/)).toBeTruthy();
  });

  it('rejects folder names containing reserved characters (e.g. ":")', async () => {
    (window as any).showDirectoryPicker = vi.fn().mockResolvedValue({ name: 'a:b' });

    render(ConfigPanel);
    await fireEvent.click(screen.getByRole('button', { name: '选择目录' }));

    expect(settings.outputDir).toBe('output_webui');
    expect(await screen.findByText(/包含非法字符/)).toBeTruthy();
  });

  it('user-cancel (AbortError) is a no-op', async () => {
    const abort = Object.assign(new Error('aborted'), { name: 'AbortError' });
    (window as any).showDirectoryPicker = vi.fn().mockRejectedValue(abort);

    render(ConfigPanel);
    await fireEvent.click(screen.getByRole('button', { name: '选择目录' }));

    await new Promise((r) => setTimeout(r, 0));
    expect(settings.outputDir).toBe('output_webui');
    expect(screen.queryByText(/选择失败/)).toBeNull();
    expect(screen.queryByText(/包含非法字符/)).toBeNull();
  });
});
