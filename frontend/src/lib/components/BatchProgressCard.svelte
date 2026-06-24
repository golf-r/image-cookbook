<script lang="ts">
  /**
   * Current-batch progress card for the batch generation view.
   *
   * What it does (R6 redesign):
   *   - Surfaces the in-progress batch distinctly from the global gallery,
   *     so the user can see "this batch's N items" as a self-contained list.
   *   - Shows the current task id + started/elapsed time so a long batch
   *     doesn't feel like a black box.
   *   - Each row is one result: success (with thumbnail fallback), failed
   *     (with the error string), skipped, or still in progress (a small
   *     spinner + the prompt id, with a muted treatment so it doesn't
   *     pretend the result is final).
   *
   * The card is empty (returns null) when there's no task or no results,
   * so it's safe to mount unconditionally from App.svelte.
   */
  import { currentTask } from '../stores/task.svelte';
  import type { ResultRow } from '../../types/api';
  import { Check, X as XIcon, SkipForward, Loader2, ImageOff } from 'lucide-svelte';

  type Props = { taskId: string | null };
  let { taskId }: Props = $props();

  // The card is only meaningful when a task is running or has finished
  // within this view. Idle / no-id hides the whole block — the gallery
  // handles "what's been generated before now".
  const visible = $derived(
    taskId !== null && (currentTask.id === taskId || currentTask.results.length > 0)
  );

  const total = $derived(currentTask.total);
  const completed = $derived(currentTask.completed);
  const pct = $derived(total > 0 ? Math.min(100, Math.round((completed / total) * 100)) : 0);
  const running = $derived(currentTask.status === 'running');

  // The most recent result is "in progress" if the task is running and we
  // have one fewer completed result than the total — meaning the next item
  // is being worked on. We mark that row with a spinner so it's visually
  // distinct from a real "skipped" or "failed" result.
  function rowState(row: ResultRow, index: number): 'success' | 'failed' | 'skipped' | 'inprogress' {
    if (row.status === 'success') return 'success';
    if (row.status === 'failed') return 'failed';
    if (row.status === 'skipped') return 'skipped';
    return 'inprogress';
  }

  function rowVisualState(row: ResultRow, index: number): 'success' | 'failed' | 'skipped' | 'inprogress' {
    const declared = rowState(row, index);
    if (declared !== 'inprogress') return declared;
    // Don't mark the last row as in-progress once the task is done.
    if (!running) return 'skipped';
    return 'inprogress';
  }
</script>

{#if visible}
  <section
    class="rounded-lg border border-zinc-200 dark:border-zinc-800
           bg-zinc-50 dark:bg-zinc-900/40
           transition-colors duration-150
           overflow-hidden"
    aria-labelledby="batch-progress-heading"
  >
    <header class="flex items-baseline justify-between px-4 py-2.5 border-b border-zinc-100 dark:border-zinc-900">
      <div class="min-w-0">
        <h3 id="batch-progress-heading" class="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
          <span class="inline-block w-1.5 h-1.5 rounded-full {running ? 'bg-zinc-700 dark:bg-zinc-300 animate-pulse' : 'bg-emerald-500'}"></span>
          本次批量
        </h3>
        <p class="mt-0.5 text-2xs text-zinc-500 dark:text-zinc-400 font-mono">
          {currentTask.id || taskId}
        </p>
      </div>
      <span class="inline-flex items-center px-1.5 py-0.5 rounded-md text-2xs font-mono tabular-nums
                   bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800
                   text-zinc-700 dark:text-zinc-300">
        {completed} / {total}
      </span>
    </header>

    <!-- Progress bar — solid accent fill on a neutral track. -->
    <div class="px-4 pt-2.5">
      <div class="h-1.5 rounded-full bg-zinc-100 dark:bg-zinc-900 overflow-hidden">
        <div
          class="h-full bg-zinc-700 dark:bg-zinc-300 transition-[width] duration-300 ease-out"
          style="width: {pct}%"
          aria-hidden="true"
        ></div>
      </div>
    </div>

    <ul class="px-4 py-2.5 space-y-1.5 max-h-[260px] overflow-y-auto">
      {#each currentTask.results as row, i (row.id || i)}
        {@const state = rowVisualState(row, i)}
        <li class="flex items-center gap-2 px-2 py-1.5 rounded-md text-xs
                   {state === 'success' ? 'bg-emerald-50/60 dark:bg-emerald-950/20' : ''}
                   {state === 'failed'  ? 'bg-rose-50/60 dark:bg-rose-950/20' : ''}
                   {state === 'skipped' ? 'bg-zinc-50/60 dark:bg-zinc-900/30' : ''}
                   {state === 'inprogress' ? 'bg-zinc-100 dark:bg-zinc-900' : ''}">
          <span class="shrink-0 w-4 h-4 grid place-items-center">
            {#if state === 'success'}
              <Check size="12" strokeWidth={2.5} class="text-emerald-600 dark:text-emerald-400" />
            {:else if state === 'failed'}
              <XIcon size="12" strokeWidth={2.5} class="text-rose-600 dark:text-rose-400" />
            {:else if state === 'skipped'}
              <SkipForward size="11" strokeWidth={2} class="text-zinc-400 dark:text-zinc-500" />
            {:else}
              <Loader2 size="12" class="animate-spin text-zinc-500 dark:text-zinc-400" />
            {/if}
          </span>
          <span class="font-mono tabular-nums text-zinc-500 dark:text-zinc-400 shrink-0 w-12 truncate">
            {row.id || `#${i + 1}`}
          </span>
          <span class="flex-1 min-w-0 truncate text-zinc-700 dark:text-zinc-200" title={row.error || row.id || ''}>
            {#if state === 'failed' && row.error}
              {row.error}
            {:else}
              <span class="inline-flex items-center gap-1">
                {#if state === 'inprogress'}
                  生成中…
                {:else if state === 'skipped'}
                  已跳过
                {:else if !row.image_path}
                  <ImageOff size="11" class="text-zinc-400" />
                  <span class="text-zinc-400 dark:text-zinc-500">无图</span>
                {:else}
                  已完成
                {/if}
              </span>
            {/if}
          </span>
        </li>
      {/each}
      {#if currentTask.results.length === 0 && running}
        <li class="flex items-center gap-2 px-2 py-1.5 text-xs text-zinc-400 dark:text-zinc-500">
          <Loader2 size="12" class="animate-spin" />
          准备中…
        </li>
      {/if}
    </ul>
  </section>
{/if}
