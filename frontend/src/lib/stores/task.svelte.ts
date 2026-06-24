import type { ResultRow } from '../../types/api';

export interface TaskState {
  id: string;
  status: 'idle' | 'running' | 'paused' | 'completed' | 'failed';
  total: number;
  completed: number;
  current: string | null;
  logs: string[];
  startedAt: number | null;
  finishedAt: number | null;
  summary: string;
  results: ResultRow[];
}

const initial: TaskState = {
  id: '',
  status: 'idle',
  total: 0,
  completed: 0,
  current: null,
  logs: [],
  startedAt: null,
  finishedAt: null,
  summary: '',
  results: [],
};

export const currentTask: TaskState = $state({ ...initial });

export function resetTask() {
  Object.assign(currentTask, initial);
}

const VALID_STATUSES: ReadonlyArray<TaskState['status']> = [
  'idle', 'running', 'paused', 'completed', 'failed',
];

function narrowStatus(s: string | undefined): TaskState['status'] | null {
  return (VALID_STATUSES as ReadonlyArray<string>).includes(s ?? '')
    ? (s as TaskState['status'])
    : null;
}

export function applySnapshot(s: { id?: string; status: TaskState['status'] | string; progress: string; results: ResultRow[]; summary: string }) {
  if (s.id) currentTask.id = s.id;
  // Narrow upstream status strings — server might send unknown values like
  // 'queued' that aren't in our union; ignore those rather than silently
  // poison `currentTask.status` and break downstream `=== 'running'` checks.
  const next = narrowStatus(typeof s.status === 'string' ? s.status : undefined);
  if (next !== null) currentTask.status = next;
  currentTask.results = s.results;
  currentTask.summary = s.summary;
  if (currentTask.status === 'running' && currentTask.startedAt == null) {
    currentTask.startedAt = Date.now();
  }
}

export function applyProgress(p: { completed: number; total: number; current_id: string | null }) {
  currentTask.completed = p.completed;
  currentTask.total = p.total;
  currentTask.current = p.current_id;
}

// Cap retained log lines to avoid unbounded memory growth on long-running
// batches. The UI only shows the tail anyway, so older entries can be dropped.
const MAX_LOG_LINES = 2000;

export function applyLog(line: string) {
  // Use push + in-place slice instead of `[...arr, line]` to avoid the
  // O(n) array copy per call (which becomes O(n²) over a long batch).
  currentTask.logs.push(line);
  if (currentTask.logs.length > MAX_LOG_LINES) {
    // Trim in-place: Svelte 5 reactivity still tracks this assignment.
    currentTask.logs = currentTask.logs.slice(-MAX_LOG_LINES);
  }
}

export function applyDone(d: { summary: string; results?: ResultRow[] }) {
  currentTask.status = 'completed';
  currentTask.summary = d.summary;
  if (d.results) currentTask.results = d.results;
  currentTask.finishedAt = Date.now();
}

export function applyError(message: string) {
  currentTask.status = 'failed';
  currentTask.summary = message;
  currentTask.finishedAt = Date.now();
}
