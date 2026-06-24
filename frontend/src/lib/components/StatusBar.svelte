<script lang="ts">
  let { status, completed, total, startedAt = null } = $props<{
    status: 'idle' | 'running' | 'paused' | 'completed' | 'failed';
    completed: number;
    total: number;
    startedAt?: number | null;
  }>();

  let eta = $derived.by(() => {
    if (status !== 'running' || !startedAt || completed < 2) return null;
    const elapsed = Date.now() - startedAt;
    const avg = elapsed / completed;
    return Math.round((avg * (total - completed)) / 1000);
  });

  const dotCls = $derived(
    status === 'running' ? 'bg-zinc-700 dark:bg-zinc-300 ring-zinc-500/30 animate-pulse'
    : status === 'completed' ? 'bg-emerald-500 ring-emerald-500/30'
    : status === 'failed' ? 'bg-rose-500 ring-rose-500/30'
    : 'bg-zinc-300 dark:bg-zinc-700 ring-zinc-300/30'
  );
  const label = $derived(
    status === 'idle' ? 'Ready'
    : status === 'running' ? 'Running'
    : status === 'completed' ? 'Done'
    : status === 'failed' ? 'Failed'
    : 'Paused'
  );
  // Failed status uses the rose accent so the status label visually matches
  // the rose status dot. Other states stay neutral zinc.
  const labelCls = $derived(
    status === 'failed'
      ? 'font-medium text-rose-500'
      : 'font-medium text-zinc-700 dark:text-zinc-300'
  );
  const pct = $derived(total > 0 ? Math.min(100, Math.round((completed / total) * 100)) : 0);
</script>

<div role="status"
     class="sticky z-20 border-t border-zinc-200 dark:border-zinc-800
            bg-white/90 dark:bg-zinc-950/90 backdrop-blur supports-[backdrop-filter]:bg-white/70 dark:supports-[backdrop-filter]:bg-zinc-950/70
            px-5 md:px-8 py-2 flex items-center gap-3 text-xs tabular-nums
            bottom-12 md:bottom-0">
  <span class="w-1.5 h-1.5 rounded-full {dotCls} ring-2 shrink-0"></span>
  <span class={labelCls}>{label}</span>
  {#if total > 0}
    <span class="text-zinc-400 dark:text-zinc-600">{completed}/{total}</span>
    <span class="text-zinc-400 dark:text-zinc-600">·</span>
    <span class="text-zinc-700 dark:text-zinc-300">{pct}%</span>
    <div class="flex-1 h-[3px] rounded-full bg-zinc-100 dark:bg-zinc-900 overflow-hidden max-w-[280px]">
      <div class="h-full bg-zinc-900 dark:bg-zinc-100 transition-all duration-300 motion-reduce:transition-none" style="width: {pct}%"></div>
    </div>
  {:else}
    <div class="flex-1"></div>
  {/if}
  {#if eta !== null}
    <span class="text-zinc-400 dark:text-zinc-600">
      {#if eta < 10}
        ETA ~10s
      {:else}
        ETA {Math.floor(eta / 60).toString().padStart(2, '0')}:{(eta % 60).toString().padStart(2, '0')}
      {/if}
    </span>
  {/if}
</div>
