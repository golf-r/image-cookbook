// @vitest-environment happy-dom
//
// Unit tests for BatchProgressCard — the in-batch progress surface
// added for the batch-mode redesign (R6).
//
// Note on store mutations: `applySnapshot` writes `results` / `summary` /
// `status` / `id`; `applyProgress` writes `completed` / `total` / `current`.
// They are deliberately split fields (the server sends results in
// snapshot+done messages, counts in progress messages), so tests that
// need a fully populated store must call BOTH.

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/svelte';

import BatchProgressCard from '../../src/lib/components/BatchProgressCard.svelte';
import { resetTask, applySnapshot, applyProgress } from '../../src/lib/stores/task.svelte';
import type { ResultRow } from '../../src/types/api';

beforeEach(() => {
  resetTask();
});

afterEach(() => {
  cleanup();
});

function mkRow(over: Partial<ResultRow> & { id: string }): ResultRow {
  return {
    id: over.id,
    filename: `${over.id}.png`,
    status: over.status ?? 'success',
    ...(over.image_path ? { image_path: over.image_path } : {}),
    ...(over.error ? { error: over.error } : {}),
  };
}

describe('BatchProgressCard — visibility', () => {
  it('renders nothing when taskId is null', () => {
    const { container } = render(BatchProgressCard, { props: { taskId: null } });
    expect(container.querySelector('section')).toBeNull();
  });

  it('renders nothing when taskId is set but the store has no current task', () => {
    const { container } = render(BatchProgressCard, { props: { taskId: 'orphan' } });
    expect(container.querySelector('section')).toBeNull();
  });

  it('renders the card once applySnapshot seeds a matching task id', () => {
    applySnapshot({
      id: 'task-1',
      status: 'running',
      progress: '开始生成...',
      results: [],
      summary: '',
    });
    const { container } = render(BatchProgressCard, { props: { taskId: 'task-1' } });
    expect(container.querySelector('section')).toBeTruthy();
    expect(container.textContent).toContain('本次批量');
    expect(container.textContent).toContain('task-1');
  });
});

describe('BatchProgressCard — progress counts', () => {
  it('shows 0 / 3 before any results arrive', () => {
    // snapshot carries the running status + empty results; progress carries
    // the counts. Together they render "0 / 3" with a flat progress bar.
    applySnapshot({ id: 't', status: 'running', progress: '', results: [], summary: '' });
    applyProgress({ completed: 0, total: 3, current_id: null });
    const { container } = render(BatchProgressCard, { props: { taskId: 't' } });
    expect(container.textContent).toMatch(/0\s*\/\s*3/);
  });

  it('updates the X/N count and progress bar as results stream in', () => {
    applySnapshot({ id: 't', status: 'running', progress: '', results: [mkRow({ id: '001' })], summary: '' });
    applyProgress({ completed: 1, total: 3, current_id: '002' });
    const { container } = render(BatchProgressCard, { props: { taskId: 't' } });
    expect(container.textContent).toMatch(/1\s*\/\s*3/);
    // 1/3 ≈ 33%
    const bar = container.querySelector('[style*="width"]') as HTMLElement | null;
    expect(bar?.style.width).toBe('33%');
  });
});

describe('BatchProgressCard — per-row states', () => {
  // The current-batch tracker treats "skipped" as a non-error outcome, so
  // it must never show the error chrome on a skipped row.
  it('marks success rows with a check', () => {
    // A success row needs image_path — that's what the component uses to
    // decide between "已完成" and the "无图" fallback.
    applySnapshot({
      id: 't', status: 'running', progress: '',
      results: [mkRow({ id: 'a', image_path: 'output_webui/a.png' })],
      summary: '',
    });
    applyProgress({ completed: 1, total: 2, current_id: 'b' });
    const { container } = render(BatchProgressCard, { props: { taskId: 't' } });
    expect(container.textContent).toContain('已完成');
  });

  it('marks failed rows with the error string', () => {
    applySnapshot({
      id: 't', status: 'running', progress: '',
      results: [mkRow({ id: 'a', status: 'failed', error: 'HTTP 429' })],
      summary: '',
    });
    applyProgress({ completed: 1, total: 2, current_id: 'b' });
    const { container } = render(BatchProgressCard, { props: { taskId: 't' } });
    expect(container.textContent).toContain('HTTP 429');
  });

  it('marks skipped rows distinctly from failed', () => {
    applySnapshot({
      id: 't', status: 'running', progress: '',
      results: [mkRow({ id: 'a', status: 'skipped' })],
      summary: '',
    });
    applyProgress({ completed: 1, total: 2, current_id: 'b' });
    const { container } = render(BatchProgressCard, { props: { taskId: 't' } });
    expect(container.textContent).toContain('已跳过');
    expect(container.textContent).not.toContain('HTTP');
  });
});
