// @vitest-environment happy-dom

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/svelte';
import { tick } from 'svelte';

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
  openTaskSocket: (taskId: string, handlers: { onMessage: (msg: any) => void }) => openTaskSocketMock(taskId, handlers),
}));

import App from '../../src/App.svelte';
import { settings, resetSettings } from '../../src/lib/stores/settings.svelte';
import { resetTask } from '../../src/lib/stores/task.svelte';

beforeEach(() => {
  resetSettings();
  resetTask();
  settings.apiKey = 'sk-test';
  wsHandler = null;
  refreshGalleryMock.mockReset();
  submitGenerateSingleMock.mockReset();
  openTaskSocketMock.mockClear();
  (globalThis as any).fetch = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ items: [] }),
  });
});

afterEach(() => cleanup());

function activeNavLabel() {
  const active = screen.getAllByRole('button').find((btn) => btn.getAttribute('aria-current') === 'page');
  return active?.textContent ?? '';
}

describe('App single generation flow', () => {
  it('keeps the user on the create page when a single-image task completes', async () => {
    submitGenerateSingleMock.mockResolvedValue({ task_id: 'task-single', status: 'started' });

    render(App);

    const textarea = screen.getByPlaceholderText('上传参考图，输入文字，描述你想象中的图片…');
    await fireEvent.input(textarea, { target: { value: 'a quiet lake' } });
    await fireEvent.click(screen.getByRole('button', { name: /^生成$/ }));

    await waitFor(() => expect(openTaskSocketMock).toHaveBeenCalledWith('task-single', expect.any(Object)));
    expect(activeNavLabel()).toContain('创作');

    wsHandler?.({
      type: 'done',
      summary: '总数: 1，成功: 1',
      results: [],
    });
    await tick();

    expect(activeNavLabel()).toContain('创作');
  });

  it('renders one merged prompt sample section without the duplicate prompt library in single mode', async () => {
    render(App);

    await waitFor(() => {
      expect(screen.getByText(/还没有任何模板/)).toBeTruthy();
    });

    expect(screen.queryByRole('heading', { name: 'Prompt 模板库' })).toBeNull();
    expect(screen.getByRole('heading', { name: '提示词样片' })).toBeTruthy();
  });
});
