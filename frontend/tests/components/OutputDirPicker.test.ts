// @vitest-environment happy-dom
//
// Unit tests for frontend/src/lib/components/OutputDirPicker.svelte
//
// Scope:
// - render happy path: label + input + picker button
// - input is bound to settings.outputDir
// - preset chips (loaded from /api/output-presets) become clickable
//   shortcuts to write settings.outputDir
// - directory picker accepts valid folder names and rejects reserved /
//   traversal characters (security regression coverage)
//
// The picker UI used to live inline in ConfigPanel; it was extracted
// into this component so the same controls can render inside the
// SinglePromptPanel bottom-hint popover.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/svelte';

import OutputDirPicker from '../../src/lib/components/OutputDirPicker.svelte';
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

describe('OutputDirPicker — render happy path', () => {
  it('renders the label, input, and picker button', () => {
    render(OutputDirPicker);
    expect(screen.getByText('输出目录')).toBeTruthy();
    const input = screen.getByPlaceholderText('output_webui') as HTMLInputElement;
    expect(input).toBeTruthy();
    expect(input.value).toBe('output_webui');
    expect(screen.getByRole('button', { name: '选择目录' })).toBeTruthy();
  });

  it('honours a custom label and pickerAriaLabel', () => {
    render(OutputDirPicker, { label: '保存到', pickerAriaLabel: '选择目标目录' });
    expect(screen.getByText('保存到')).toBeTruthy();
    expect(screen.getByRole('button', { name: '选择目标目录' })).toBeTruthy();
  });

  it('two-way-binds the input to settings.outputDir', async () => {
    render(OutputDirPicker);
    const input = screen.getByPlaceholderText('output_webui') as HTMLInputElement;
    await fireEvent.input(input, { target: { value: 'my_art' } });
    expect(settings.outputDir).toBe('my_art');
  });
});

describe('OutputDirPicker — preset chips', () => {
  it('renders one chip per preset returned by /api/output-presets', async () => {
    (globalThis as any).fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        items: [
          { path: 'output_webui/a', label: 'a', exists: true },
          { path: 'output_webui/b', label: 'b', exists: true },
        ],
      }),
    });

    render(OutputDirPicker);
    expect(await screen.findByRole('button', { name: 'output_webui/a' })).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'output_webui/b' })).toBeTruthy();
  });

  it('clicking a preset chip sets settings.outputDir', async () => {
    (globalThis as any).fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ items: [{ path: 'picked-preset', label: 'p', exists: true }] }),
    });

    render(OutputDirPicker);
    const chip = await screen.findByRole('button', { name: 'picked-preset' });
    await fireEvent.click(chip);
    expect(settings.outputDir).toBe('picked-preset');
  });

  it('does not render any chip when /api/output-presets returns no items', async () => {
    (globalThis as any).fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ items: [] }),
    });
    render(OutputDirPicker);
    // Wait a tick for the fetch to settle.
    await new Promise((r) => setTimeout(r, 0));
    // No preset chips rendered.
    expect(screen.queryByRole('button', { name: 'output_webui' })).toBeNull();
  });
});

describe('OutputDirPicker — directory picker (security)', () => {
  it('a valid folder name from showDirectoryPicker is written verbatim to settings.outputDir', async () => {
    (window as any).showDirectoryPicker = vi.fn().mockResolvedValue({ name: 'myproject' });

    render(OutputDirPicker);
    await fireEvent.click(screen.getByRole('button', { name: '选择目录' }));

    await waitFor(() => {
      expect(settings.outputDir).toBe('myproject');
    });
  });

  it('rejects folder names containing ".." (path traversal guard)', async () => {
    (window as any).showDirectoryPicker = vi.fn().mockResolvedValue({ name: '..evil' });

    render(OutputDirPicker);
    await fireEvent.click(screen.getByRole('button', { name: '选择目录' }));

    expect(settings.outputDir).toBe('output_webui');
    expect(await screen.findByText(/包含非法字符/)).toBeTruthy();
  });

  it('rejects folder names containing reserved characters (e.g. ":")', async () => {
    (window as any).showDirectoryPicker = vi.fn().mockResolvedValue({ name: 'a:b' });

    render(OutputDirPicker);
    await fireEvent.click(screen.getByRole('button', { name: '选择目录' }));

    expect(settings.outputDir).toBe('output_webui');
    expect(await screen.findByText(/包含非法字符/)).toBeTruthy();
  });

  it('user-cancel (AbortError) is a no-op', async () => {
    const abort = Object.assign(new Error('aborted'), { name: 'AbortError' });
    (window as any).showDirectoryPicker = vi.fn().mockRejectedValue(abort);

    render(OutputDirPicker);
    await fireEvent.click(screen.getByRole('button', { name: '选择目录' }));

    await new Promise((r) => setTimeout(r, 0));
    expect(settings.outputDir).toBe('output_webui');
    expect(screen.queryByText(/选择失败/)).toBeNull();
  });
});