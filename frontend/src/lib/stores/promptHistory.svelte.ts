/**
 * Session-scoped history of prompts submitted via SinglePromptPanel. Newest
 * first; capped at MAX entries. Persisted to sessionStorage under
 * `singlePrompt.history` so it survives navigation but is cleared when the
 * tab closes (per privacy expectations).
 *
 * In environments where sessionStorage throws (privacy mode, sandboxed
 * iframes), the store silently falls back to an in-memory array.
 */

const KEY = 'singlePrompt.history';
const MAX = 5;

interface HistoryEntry {
  prompt: string;
  at: number;
}

function safeRead(): HistoryEntry[] {
  if (typeof sessionStorage === 'undefined') return [];
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((e) => e && typeof e.prompt === 'string') as HistoryEntry[];
  } catch {
    return [];
  }
}

function safeWrite(entries: HistoryEntry[]) {
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.setItem(KEY, JSON.stringify(entries));
  } catch {
    // privacy mode / quota — silently fall back to in-memory only
  }
}

const initial = safeRead();

export const promptHistory: { items: HistoryEntry[] } = $state({ items: initial });

function dedupePush(entries: HistoryEntry[], next: HistoryEntry): HistoryEntry[] {
  // De-dupe consecutive identical entries to avoid flooding on retry.
  if (entries[0] && entries[0].prompt === next.prompt) {
    return [next, ...entries.slice(1)];
  }
  return [next, ...entries].slice(0, MAX);
}

/**
 * Record a successful submission. Safe to call repeatedly — failures are
 * swallowed because history is best-effort.
 */
export function recordPrompt(prompt: string) {
  const trimmed = prompt.trim();
  if (!trimmed) return;
  const entry: HistoryEntry = { prompt: trimmed, at: Date.now() };
  promptHistory.items = dedupePush(promptHistory.items, entry);
  safeWrite(promptHistory.items);
}

export function clearPromptHistory() {
  promptHistory.items = [];
  if (typeof sessionStorage !== 'undefined') {
    try { sessionStorage.removeItem(KEY); } catch {}
  }
}