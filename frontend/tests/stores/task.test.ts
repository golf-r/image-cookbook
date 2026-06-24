import { describe, it, expect, beforeEach } from 'vitest';
import { currentTask, applyProgress, applyDone, applySnapshot, resetTask } from '../../src/lib/stores/task.svelte';

describe('task store', () => {
  beforeEach(() => resetTask());

  it('applyProgress updates counters and current id', () => {
    applySnapshot({ id: 't1', status: 'running', progress: '', results: [], summary: '' });
    applyProgress({ completed: 12, total: 50, current_id: '013' });
    expect(currentTask.completed).toBe(12);
    expect(currentTask.current).toBe('013');
  });

  it('applyDone marks status and stamps summary', () => {
    applySnapshot({ id: 't1', status: 'running', progress: '', results: [], summary: '' });
    applyDone({ summary: '总数: 1, 成功: 1' });
    expect(currentTask.status).toBe('completed');
    expect(currentTask.summary).toBe('总数: 1, 成功: 1');
    expect(currentTask.finishedAt).not.toBeNull();
  });

  it('preserves final results sent with the done event', () => {
    applySnapshot({
      id: 'task-single',
      status: 'running',
      progress: '开始生成...',
      results: [],
      summary: '',
    });

    applyDone({
      summary: '总数: 1，成功: 1',
      results: [{ id: 'single-abc123', filename: 'single-abc123.png', status: 'success' }],
    });

    expect(currentTask.status).toBe('completed');
    expect(currentTask.results).toEqual([
      { id: 'single-abc123', filename: 'single-abc123.png', status: 'success' },
    ]);
    expect(currentTask.summary).toBe('总数: 1，成功: 1');
  });
});
