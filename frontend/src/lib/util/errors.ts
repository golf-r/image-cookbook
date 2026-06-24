/**
 * Error classification for the SinglePromptPanel. Each classification is a pure
 * function so it can be unit-tested without any DOM or fetch mocking.
 *
 * Output shape:
 *   { type, message, taskId? }
 *
 * `type` is one of:
 *   - network:    connectivity / DNS / TLS / timeout
 *   - auth:       401/403, missing API key, "invalid_api_key"
 *   - validation: 4xx (except 401/403) — client-side or upstream payload errors
 *   - backend:    5xx — server-side failures
 *   - unknown:    anything else
 */

export type ErrorType = 'network' | 'auth' | 'validation' | 'backend' | 'unknown';

export interface ClassifiedError {
  type: ErrorType;
  message: string;
  taskId?: string;
}

interface MaybeError {
  status?: number;
  statusCode?: number;
  code?: string;
  message?: string;
  data?: { task_id?: string; taskId?: string };
  cause?: unknown;
}

/**
 * Lowercase lookup against the few literal signatures ofetch / native fetch
 * produce, plus the API backend's own error envelopes.
 */
function readStatus(e: unknown): number | undefined {
  if (!e || typeof e !== 'object') return undefined;
  const obj = e as MaybeError;
  if (typeof obj.status === 'number') return obj.status;
  if (typeof obj.statusCode === 'number') return obj.statusCode;
  const cause = obj.cause as MaybeError | undefined;
  if (cause && typeof cause.status === 'number') return cause.status;
  return undefined;
}

function readMessage(e: unknown): string {
  if (e == null) return '';
  if (e instanceof Error) return e.message || '';
  if (typeof e === 'string') return e;
  if (typeof e === 'object') {
    const obj = e as MaybeError;
    if (typeof obj.message === 'string') return obj.message;
  }
  return '';
}

function readTaskId(e: unknown): string | undefined {
  if (!e || typeof e !== 'object') return undefined;
  const obj = e as MaybeError;
  if (obj.data && typeof obj.data === 'object') {
    if (typeof obj.data.task_id === 'string') return obj.data.task_id;
    if (typeof obj.data.taskId === 'string') return obj.data.taskId;
  }
  return undefined;
}

/**
 * Pure classifier — easy to unit-test.
 */
export function classifyError(e: unknown): ClassifiedError {
  const status = readStatus(e);
  const message = readMessage(e) || '提交失败';
  const taskId = readTaskId(e);

  if (status === 401 || status === 403) {
    return { type: 'auth', message, taskId };
  }
  if (status === undefined && /(network|fetch|timeout|abort|econn|ENOTFOUND|ETIMEDOUT|Failed to fetch|NetworkError)/i.test(message)) {
    return { type: 'network', message, taskId };
  }
  if (status === undefined && /api[_-]?key/i.test(message)) {
    return { type: 'auth', message, taskId };
  }
  if (status !== undefined && status >= 400 && status < 500) {
    return { type: 'validation', message, taskId };
  }
  if (status !== undefined && status >= 500) {
    return { type: 'backend', message, taskId };
  }
  return { type: 'unknown', message, taskId };
}

/**
 * Compact human label per error type — used for the badge color in the alert.
 * Exposed so component code doesn't need to duplicate the strings.
 */
export function errorTypeLabel(type: ErrorType): string {
  switch (type) {
    case 'network': return '网络';
    case 'auth': return '鉴权';
    case 'validation': return '参数';
    case 'backend': return '服务端';
    case 'unknown': return '异常';
  }
}