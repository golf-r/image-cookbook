<script lang="ts">
  import { Loader2, KeyRound, ArrowRight, Upload, Sparkles, Square, AlertTriangle } from 'lucide-svelte';
  import { settings, resolveRequestParams } from '../stores/settings.svelte';
  import { prompts } from '../stores/prompts.svelte';
  import { submitGenerate } from '../api/tasks';
  import { applySnapshot, resetTask, currentTask } from '../stores/task.svelte';
  import { t } from '../i18n/strings.svelte';

  let { onStarted, onNeedKey, onCancel } = $props<{
    onStarted?: (taskId: string) => void;
    onNeedKey?: () => void;
    onCancel?: () => void;
  }>();

  // Local pending bridges the gap between user click and the store reflecting
  // 'running' (submitGenerate is async). Once the store status moves out of
  // the click-launched window, the effect below clears it so retries after a
  // failure are not stuck disabled.
  let localPending = $state(false);

  // Derive the actual running state from the task store so it stays in sync
  // even if the task transitions failed/completed/idle elsewhere (e.g. WS
  // error event from App.svelte).
  const running = $derived(localPending || currentTask.status === 'running');

  // Provider-aware "is a key set" check: when the selected model is a
  // MiniMax preset, resolveRequestParams will use the dedicated MiniMax key
  // (falling back to the openai-compatible key), so the CTA reflects the
  // key the request will actually use.
  const resolvedKey = $derived(resolveRequestParams(settings).apiKey);
  const noKey = $derived(!resolvedKey);
  const noPrompts = $derived(prompts.total === 0);
  const ready = $derived(!noKey && !noPrompts);

  // Live progress pulled straight from the task store. Shown on the
  // brand-glow progress strip beneath the primary CTA while running.
  const progressPct = $derived.by(() => {
    const total = currentTask.total;
    if (total <= 0) return 0;
    return Math.min(100, Math.max(0, Math.round((currentTask.completed / total) * 100)));
  });
  const progressLabel = $derived(
    currentTask.total > 0
      ? `${currentTask.completed}/${currentTask.total}`
      : t('generate.running')
  );

  // When the store leaves the click-launched window (either it picks up
  // 'running', or it terminated as failed/completed), drop localPending so
  // the button reflects store truth and a retry after failure isn't stuck.
  // Note: 'idle' is intentionally NOT included — resetTask() flips status to
  // 'idle' synchronously inside start() before the awaited submit resolves,
  // and clearing localPending there would briefly un-disable the button
  // while the request is still in flight.
  $effect(() => {
    const s = currentTask.status;
    if (s === 'running' || s === 'failed' || s === 'completed') {
      localPending = false;
    }
  });

  async function start() {
    if (!ready) return;          // disabled CTA; defensive guard for keyboard activation
    if (running) return;
    localPending = true;
    resetTask();
    try {
      // Use the resolved params so the same key/endpoint/model that gated
      // the CTA is the one we send. Closes the gap where a user on the
      // MiniMax model could click the CTA and have submitGenerate submit
      // an empty openai-compatible key.
      const params = resolveRequestParams(settings);
      const r = await submitGenerate({
        prompts_path: prompts.fileName || 'prompts.json',
        prompts_text: prompts.text,
        out_dir: settings.outputDir,
        endpoint: params.endpoint,
        model: params.model,
        api_key: params.apiKey,
        size: settings.size,
        workers: settings.workers,
        start: 1,
        limit: null,
      });
      applySnapshot({ id: r.task_id, status: 'running', progress: '启动中', results: [], summary: '' });
      onStarted?.(r.task_id);
    } catch (e) {
      // Reset localPending immediately so the user can retry without waiting
      // for a status flip; applySnapshot below will also flip status to
      // 'failed', which the effect above would clear regardless.
      localPending = false;
      applySnapshot({ status: 'failed', progress: '启动失败', results: [], summary: String(e) });
    }
  }
</script>

<div class="space-y-2 min-w-0">
  <!--
    Disabled-reason chip — sits ABOVE the primary CTA so the user sees
    the prerequisite before reading the disabled button. The `noKey`
    variant stays a real button (clicking it opens Settings); the
    `noPrompts` variant is a passive span because the upload drop-zone
    is already visible right above.
  -->
  {#if !ready && !running}
    {#if noKey}
      <button
        type="button"
        onclick={onNeedKey}
        id="generate-cta-reason"
        aria-label="前往设置 API 密钥"
        class="w-full inline-flex items-center justify-center gap-1.5
               py-1.5 rounded-full text-xs font-medium
               bg-amber-500/15 text-amber-700 dark:text-amber-300
               ring-1 ring-amber-400/30
               hover:bg-amber-500/25 transition-colors duration-150
               focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
      >
        <AlertTriangle size="11" strokeWidth={2} aria-hidden="true" />
        {t('generate.disabled', undefined, { reason: t('generate.disabled.reason.noApiKey') })}
        <KeyRound size="11" strokeWidth={1.75} aria-hidden="true" />
      </button>
    {:else if noPrompts}
      <span
        id="generate-cta-reason"
        role="status"
        class="w-full inline-flex items-center justify-center gap-1.5
               py-1.5 rounded-full text-xs font-medium
               bg-amber-500/15 text-amber-700 dark:text-amber-300
               ring-1 ring-amber-400/30"
      >
        <AlertTriangle size="11" strokeWidth={2} aria-hidden="true" />
        {t('generate.disabled', undefined, { reason: t('generate.disabled.reason.noPrompts') })}
        <Upload size="11" strokeWidth={1.75} aria-hidden="true" />
      </span>
    {/if}
  {/if}

  <!--
    Primary CTA is always the same shape ("开始生成 …") regardless of
    state, so the user always recognises the action. When a prerequisite
    is missing, the same button is rendered in a disabled state and the
    reason is exposed via the chip above and aria-describedby.
  -->
  <button
    onclick={start}
    disabled={!ready || running}
    aria-describedby={!ready && !running ? 'generate-cta-reason' : undefined}
    aria-label={!ready
      ? (noKey ? '设置 API 密钥后才能开始生成' : '先上传 prompts.json 才能开始生成')
      : (running ? `${t('generate.running')} · ${progressLabel}` : `${t('generate.idle')} · ${prompts.total} ${t('generate.itemCount')}`)}
    class="group relative w-full inline-flex items-center justify-center gap-2.5
           py-3 rounded-xl text-[14px] font-semibold tracking-tight
           btn-brand overflow-hidden
           focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]
           focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-zinc-950"
  >
    {#if running}
      <!-- Live progress overlay — fills left→right. No shimmer / no
           gradient — quieter than the previous version. -->
      <div
        class="absolute inset-y-0 left-0 bg-white/15 transition-[width] duration-300 ease-out pointer-events-none"
        style="width: {progressPct}%"
        aria-hidden="true"
      ></div>
      <Loader2 size="15" class="spin-smooth shrink-0" />
      <span class="relative">{t('generate.running')} · {progressLabel}</span>
      <span class="relative ml-1 inline-flex items-center px-1.5 py-0.5 rounded-md bg-white/20 text-[10px] font-mono tabular-nums">
        {progressPct}%
      </span>
      {#if onCancel}
        <span
          role="button"
          tabindex="0"
          onclick={(e) => { e.stopPropagation(); onCancel?.(); }}
          onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); onCancel?.(); } }}
          aria-label="取消生成"
          aria-keyshortcuts="Escape"
          title="取消"
          class="relative ml-1 inline-flex items-center justify-center w-6 h-6 rounded-md bg-white/15 hover:bg-white/30 transition-colors cursor-pointer"
        >
          <Square size="10" strokeWidth={2.5} fill="currentColor" />
        </span>
      {/if}
      <!-- Polite live-region announcement — surfaces "生成中 N/M" to SR
           users each time the progress ticks (debounced by the browser). -->
      <span class="sr-only" aria-live="polite">{t('generate.running')} {progressLabel}</span>
    {:else}
      <Sparkles size="15" strokeWidth={2} class="shrink-0" />
      <span>开始生成</span>
      <span class="inline-flex items-center px-1.5 py-0.5 rounded-md bg-white/20 text-[10px] font-mono tabular-nums">
        {prompts.total} {t('generate.itemCount')}
      </span>
      <ArrowRight size="14" strokeWidth={2.25} class="shrink-0 transition-transform duration-200 group-hover:translate-x-0.5" />
    {/if}
  </button>

  <p class="text-[10px] text-zinc-400 dark:text-zinc-600 text-center font-mono truncate" title={settings.outputDir}>
    → {settings.outputDir}/
  </p>
</div>
