# Prompt Generation UX Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Make single-image generation feel synchronous by waiting in place and showing the result inline, while removing the duplicate prompt-only template area from single mode.

**Architecture:** Keep batch and single generation on the same task/WebSocket store, but pass a generation source from `App.svelte` so completion behavior differs by mode. Extend task completion to preserve result rows, and let `SinglePromptPanel` derive the generated-image URL from the completed task result. Single mode uses `TemplateShowcase` as the only prompt + image template surface.

**Tech Stack:** Svelte 5 runes, TypeScript, Vitest + @testing-library/svelte, FastAPI WebSocket events.

---

### Task 1: Preserve final task results on completion

**Files:**
- Modify: `frontend/src/lib/stores/task.svelte.ts:79-83`
- Test: `frontend/tests/stores/task.test.ts`

**Step 1: Write the failing test**

Create `frontend/tests/stores/task.test.ts`:

```ts
import { describe, it, expect, beforeEach } from 'vitest';
import { resetTask, currentTask, applySnapshot, applyDone } from '../../src/lib/stores/task.svelte';

describe('task store completion', () => {
  beforeEach(() => resetTask());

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
```

**Step 2: Run test to verify it fails**

Run:

```bash
cd frontend && npm run test -- tests/stores/task.test.ts
```

Expected: FAIL because `applyDone` ignores `results`.

**Step 3: Write minimal implementation**

Change `applyDone` to accept optional results and copy them when present:

```ts
export function applyDone(d: { summary: string; results?: ResultRow[] }) {
  currentTask.status = 'completed';
  currentTask.summary = d.summary;
  if (d.results) currentTask.results = d.results;
  currentTask.finishedAt = Date.now();
}
```

**Step 4: Run test to verify it passes**

Run:

```bash
cd frontend && npm run test -- tests/stores/task.test.ts
```

Expected: PASS.

---

### Task 2: Send final results in backend and WebSocket types

**Files:**
- Modify: `api.py:416-419`, `api.py:503-506`
- Modify: `frontend/src/lib/api/ws.ts:1-6`
- Test: `frontend/tests/stores/task.test.ts` from Task 1 remains the frontend contract

**Step 1: Write/confirm failing contract**

Task 1’s test already proves the frontend expects `done.results`. No additional backend unit test is needed for this small event shape because the WebSocket broadcaster is not isolated in existing tests.

**Step 2: Implement backend event shape**

In both `/api/generate` and `/api/generate-single` done broadcasts, include final `results`:

```py
_broadcast_progress(task_id, {
    "type": "done",
    "summary": _summarize_results(req.out_dir),
    "results": results,
})
```

**Step 3: Implement frontend type shape**

Change `frontend/src/lib/api/ws.ts` done message type:

```ts
| { type: 'done'; summary: string; results?: any[] }
```

**Step 4: Run focused tests**

Run:

```bash
cd frontend && npm run test -- tests/stores/task.test.ts
```

Expected: PASS.

---

### Task 3: Make single submit wait on the running task and show inline result

**Files:**
- Modify: `frontend/src/lib/components/SinglePromptPanel.svelte`
- Test: `frontend/tests/components/SinglePromptPanel.test.ts`

**Step 1: Write failing component tests**

Create `frontend/tests/components/SinglePromptPanel.test.ts` with mocks for `submitGenerateSingle`, `refreshGallery`, and settings/task stores. Include these tests:

```ts
// @vitest-environment happy-dom

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/svelte';

const submitGenerateSingleMock = vi.fn();
const refreshGalleryMock = vi.fn();

vi.mock('../../src/lib/api/tasks', () => ({
  submitGenerateSingle: (payload: any) => submitGenerateSingleMock(payload),
}));
vi.mock('../../src/lib/api/gallery', () => ({
  refreshGallery: (outDir: string) => refreshGalleryMock(outDir),
}));

import SinglePromptPanel from '../../src/lib/components/SinglePromptPanel.svelte';
import { settings, resetSettings } from '../../src/lib/stores/settings.svelte';
import { resetTask, currentTask, applyDone } from '../../src/lib/stores/task.svelte';

beforeEach(() => {
  resetSettings();
  resetTask();
  settings.apiKey = 'sk-test';
  submitGenerateSingleMock.mockReset();
  refreshGalleryMock.mockReset();
});

afterEach(() => cleanup());

function renderPanel(props: Record<string, any> = {}) {
  return render(SinglePromptPanel, {
    props: {
      prompt: '',
      referenceImage: null,
      size: settings.size,
      model: settings.model,
      endpoint: settings.endpoint,
      onStarted: vi.fn(),
      onNeedKey: vi.fn(),
      ...props,
    },
  });
}

describe('SinglePromptPanel generation lifecycle', () => {
  it('keeps the button in generating state after single submit starts a task', async () => {
    submitGenerateSingleMock.mockResolvedValue({ task_id: 'task-single', status: 'started' });
    const onStarted = vi.fn();
    renderPanel({ prompt: 'a quiet lake', onStarted });

    await fireEvent.click(screen.getByRole('button', { name: /^生成$/ }));

    await waitFor(() => expect(onStarted).toHaveBeenCalledWith('task-single'));
    expect(currentTask.status).toBe('running');
    expect(screen.getByRole('button', { name: /生成中|等待出图/ })).toBeTruthy();
  });

  it('renders the generated image inline when the active single task completes', async () => {
    submitGenerateSingleMock.mockResolvedValue({ task_id: 'task-single', status: 'started' });
    renderPanel({ prompt: 'a quiet lake' });

    await fireEvent.click(screen.getByRole('button', { name: /^生成$/ }));
    await waitFor(() => expect(currentTask.id).toBe('task-single'));

    applyDone({
      summary: '总数: 1，成功: 1',
      results: [{ id: 'single-abc123', filename: 'single-abc123.png', status: 'success' }],
    });

    await waitFor(() => {
      expect(screen.getByAltText('single-abc123.png')).toBeTruthy();
    });
    expect((screen.getByAltText('single-abc123.png') as HTMLImageElement).src).toContain('/api/images/single-abc123.png');
  });
});
```

**Step 2: Run test to verify it fails**

Run:

```bash
cd frontend && npm run test -- tests/components/SinglePromptPanel.test.ts
```

Expected: FAIL because the component returns to `success/idle` after submission and has no inline result preview.

**Step 3: Write minimal implementation**

In `SinglePromptPanel.svelte`:

- Import `applySnapshot` and `currentTask` from `../stores/task.svelte`.
- Change state machine to include `generating` or derive generation from `currentTask.status === 'running'` and active task id.
- Track `activeTaskId` locally after `submitGenerateSingle` resolves.
- After submit success, call:

```ts
applySnapshot({ id: res.task_id, status: 'running', progress: '开始生成...', results: [], summary: '' });
```

- Do not set the panel back to idle after 600ms. Keep the button disabled while the active task is running.
- Add derived successful result:

```ts
const activeResult = $derived.by(() => {
  if (!activeTaskId || currentTask.id !== activeTaskId || currentTask.status !== 'completed') return null;
  return currentTask.results.find((r) => r.status === 'success' && r.filename) ?? null;
});
const activeImageUrl = $derived(activeResult ? `/api/images/${encodeURIComponent(activeResult.filename)}?out_dir=${encodeURIComponent(settings.outputDir)}` : '');
```

- Render an inline result card below the textarea/bottom row when `activeResult` exists:

```svelte
{#if activeResult}
  <div class="border-t border-zinc-100 dark:border-zinc-900 bg-zinc-50/60 dark:bg-zinc-900/20 px-4 py-4">
    <div class="flex items-center justify-between mb-2">
      <span class="text-[12px] font-medium text-emerald-700 dark:text-emerald-300">生成完成</span>
      <span class="text-[10.5px] font-mono text-zinc-400">{activeResult.filename}</span>
    </div>
    <img src={activeImageUrl} alt={activeResult.filename} class="w-full max-h-[420px] object-contain rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950" />
  </div>
{/if}
```

- Render a compact waiting panel while active task is running.
- If active task completes with no successful result, show the existing inline error style with a message like `生成结束，但没有成功图片`.

**Step 4: Run test to verify it passes**

Run:

```bash
cd frontend && npm run test -- tests/components/SinglePromptPanel.test.ts
```

Expected: PASS.

---

### Task 4: Keep single completion on create page; keep batch completion switching to gallery

**Files:**
- Modify: `frontend/src/App.svelte:51-62`, `frontend/src/App.svelte:118-127`, `frontend/src/App.svelte:159`
- Optional Test: `frontend/tests/components/App.single-flow.test.ts` if current test harness supports App-level tests

**Step 1: Write failing App-level behavior test if feasible**

If feasible in the current harness, mount `App.svelte`, mock WebSocket/gallery/template APIs, start in single mode, simulate a `done` message, and assert the `创作` navigation remains active. If setup becomes larger than the implementation, rely on the `SinglePromptPanel` component test plus manual verification.

**Step 2: Implement source-aware task start**

In `App.svelte`, add:

```ts
type TaskSource = 'single' | 'batch';
let activeTaskSource = $state<TaskSource | null>(null);

function onStarted(taskId: string, source: TaskSource = 'batch') {
  activeTaskSource = source;
  closeSocket?.();
  closeSocket = openTaskSocket(taskId, {
    onMessage: (m: WsMessage) => {
      if (m.type === 'snapshot') applySnapshot(m);
      else if (m.type === 'progress') applyProgress(m);
      else if (m.type === 'log') applyLog(m.line);
      else if (m.type === 'done') {
        applyDone(m);
        if (activeTaskSource === 'batch') active = 'gallery';
        refreshGallery(settings.outputDir);
      } else if (m.type === 'error') applyError(m.message);
    },
  });
}
```

Pass source from children:

```svelte
<SinglePromptPanel ... onStarted={(taskId) => onStarted(taskId, 'single')} />
<GenerateButton ... onStarted={(taskId) => onStarted(taskId, 'batch')} />
```

**Step 3: Run focused tests**

Run:

```bash
cd frontend && npm run test -- tests/components/SinglePromptPanel.test.ts tests/stores/task.test.ts
```

Expected: PASS.

---

### Task 5: Remove duplicate single-mode Prompt Template Library

**Files:**
- Modify: `frontend/src/App.svelte:130-136`
- Modify: `frontend/src/lib/components/TemplateShowcase.svelte:99-107`
- Optional: `frontend/src/lib/i18n/strings.svelte.ts:37-43`

**Step 1: Write/adjust expectation**

Use the existing visual/component tests for `TemplateShowcase`. No new test is required for removing one component instance from App unless App tests are added in Task 4.

**Step 2: Remove redundant render**

Delete this single-mode block from `App.svelte`:

```svelte
<div class="mb-6">
  <TemplateLibrary onPick={pickTemplate} showPreviewBadge />
</div>
```

Keep `TemplateLibrary` import only if it is still used elsewhere; otherwise remove its import from `App.svelte`.

**Step 3: Make remaining showcase copy explicit**

Change `TemplateShowcase` header/subtitle to communicate that it is the combined prompt + image area:

```svelte
<h2>提示词样片</h2>
<p>选择带样片的提示词，一键填入上方输入框；无样片模板可直接生成</p>
```

If using i18n, update `showcase.title` and add/use a `showcase.subtitle` key.

**Step 4: Run focused tests**

Run:

```bash
cd frontend && npm run test -- tests/components/TemplateShowcase.test.ts
```

Expected: PASS.

---

### Task 6: Full verification

**Files:**
- No code changes unless verification reveals failures.

**Step 1: Type-check/build**

Run:

```bash
cd frontend && npm run check
```

Expected: PASS, no Svelte/TypeScript errors.

**Step 2: Frontend unit tests**

Run:

```bash
cd frontend && npm run test
```

Expected: PASS for all non-skipped tests.

**Step 3: Backend smoke tests if available**

Run:

```bash
pytest tests/test_api_browse.py tests/test_validate_safe_name.py -q
```

Expected: PASS.

**Step 4: Manual browser verification**

Run the app and verify:

1. Single mode shows one prompt composer and one `提示词样片` section, not a second `Prompt 模板库` section.
2. Clicking `生成` changes the button to a waiting/generating state and keeps the user on `创作`.
3. When the task completes, the generated image appears directly below the composer and the gallery below refreshes.
4. Batch mode still switches to gallery on completion.

---

## Root-cause notes

- Root cause for duplicate copy: `App.svelte` renders both `TemplateLibrary` and `TemplateShowcase` in single mode.
- Root cause for confusing single submit: `/api/generate-single` is asynchronous, but `SinglePromptPanel` treats the request response as final success and `App.svelte` switches tabs for every done event.
- Root cause for missing inline image: WebSocket `done` lacks typed final results and `applyDone()` drops result rows.
