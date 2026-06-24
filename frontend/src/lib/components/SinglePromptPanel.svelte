<script lang="ts">
  import {
    Sparkles,
    Loader2,
    X,
    Check,
    AlertCircle,
    CheckCircle2,
    RotateCw,
    AlertTriangle,
    FolderOpen,
  } from 'lucide-svelte';
  import { submitGenerateSingle } from '../api/tasks';
  import { settings, resolveRequestParams } from '../stores/settings.svelte';
  import { applySnapshot, currentTask, resetTask } from '../stores/task.svelte';
  import { classifyError, type ClassifiedError, errorTypeLabel } from '../util/errors';
  import { recordPrompt, promptHistory } from '../stores/promptHistory.svelte';
  import { t } from '../i18n/strings.svelte';
  import OutputDirPicker from './OutputDirPicker.svelte';
  import ModelDropdown from './ModelDropdown.svelte';
  import { onMount } from 'svelte';

  /**
   * State machine:
   *   IDLE → SUBMITTING → GENERATING → SUCCESS → IDLE  (auto, 600ms)
   *   IDLE → SUBMITTING → ERROR      → RETRYING → IDLE
   *
   * The button only transitions SUCCESS automatically; the ERROR state is
   * sticky until the user dismisses / retries.
   *
   * Contract change (vs. prior version): after a successful submit the panel
   * does NOT clear `prompt` itself. The parent (`App.svelte`) decides what to
   * do with the prompt; the panel just calls `onStarted(taskId)` and records
   * the prompt to history. To restore clearing behavior, listen to the new
   * `onSubmitted` event (which fires before `onStarted`).
   */
  type SubmitState = 'idle' | 'submitting' | 'generating' | 'success' | 'error';

  type Props = {
    prompt?: string;
    size: string;
    /**
     * Fires when a task is started on the backend.
     *
     * The submit payload's `endpoint` / `model` / `api_key` are NOT
     * injected as props — they come from `resolveRequestParams(settings)`
     * so a MiniMax preset routes to `api.MiniMax.chat` with the MiniMax
     * key instead of the legacy OpenAI-style endpoint/key.
     */
    onStarted: (taskId: string) => void;
    /** Fires when the backend reports no API key — parent should open settings. */
    onNeedKey: () => void;
    /**
     * Fires immediately after a successful submit, before `onStarted`.
     * Parents can use this to clear the prompt (replacing prior internal clear).
     */
    onSubmitted?: (info: { taskId: string; prompt: string }) => void;
    /** Optional soft cap used for the char counter color tiers. Default 1000. */
    charLimit?: number;
    /**
     * "Open settings" callback. The SinglePromptPanel no longer surfaces a
     * compact model badge; the toolbar carries a `ModelDropdown` (variant
     * 'toolbar') whose popover contains an "Open settings" link that
     * invokes this callback. SettingsDialog (endpoint + key config) stays
     * the only configuration surface — single-mode now has a single model
     * selection point.
     */
    onOpenSettings?: () => void;
  };

  let {
    prompt = $bindable(''),
    size,
    onStarted,
    onNeedKey,
    onSubmitted,
    charLimit = 1000,
    onOpenSettings,
  }: Props = $props();

  let submitState = $state<SubmitState>('idle');
  let activeTaskId = $state('');
  let activeOutDir = $state('');
  let taskFailureMessage = $state('');
  let classified = $state<ClassifiedError | null>(null);
  let textareaEl: HTMLTextAreaElement | null = $state(null);

  // Output-dir popover (single-mode only — batch mode uses ConfigPanel's
  // picker). Clicking the output dir in the bottom hint opens it; Escape or
  // a click outside dismisses.
  let outDirOpen = $state(false);
  let outDirAnchorEl: HTMLButtonElement | null = $state(null);

  // success toast (3s) and textarea border tint (600ms)
  let showSuccessToast = $state(false);
  let toastTimer: ReturnType<typeof setTimeout> | null = null;
  let borderTimer: ReturnType<typeof setTimeout> | null = null;

  // Index used to cycle through history with consecutive ↑ presses
  // (the popover UI used to drive this; the keyboard shortcut is the
  // only remaining entry point).
  let historyCursor = $state(0);

  // Common aspect ratios — match the reference chip row
  const sizeChips = [
    { value: '1024x1024', label: '1:1' },
    { value: '1536x1024', label: '3:2' },
    { value: '1024x1536', label: '2:3' },
    { value: '2048x2048', label: '2K' },
    { value: '3840x2160', label: '4K' },
  ];

  const activeTaskRunning = $derived(!!activeTaskId && currentTask.id === activeTaskId && currentTask.status === 'running');
  const isWaiting = $derived(submitState === 'submitting' || submitState === 'generating' || activeTaskRunning);
  const activeResult = $derived.by(() => {
    if (!activeTaskId || currentTask.id !== activeTaskId || currentTask.status !== 'completed') return null;
    return currentTask.results.find((r) => (r.status === 'success' || r.status === 'skipped') && !!r.filename) ?? null;
  });
  const activeFailedResult = $derived.by(() => {
    if (!activeTaskId || currentTask.id !== activeTaskId || currentTask.status !== 'completed') return null;
    return currentTask.results.find((r) => r.status === 'failed' && !!r.error) ?? null;
  });
  const activeImageUrl = $derived(
    activeResult
      ? `/api/images/${encodeURIComponent(activeResult.filename)}?out_dir=${encodeURIComponent(activeOutDir || settings.outputDir)}`
      : '',
  );
  const canSubmit = $derived(!activeTaskRunning && submitState !== 'submitting' && submitState !== 'generating' && prompt.trim().length > 0);

  // Human-readable reason the CTA is disabled (only when *idle* — once the
  // request is in flight the button reflects the running state, not a
  // missing prerequisite). Falls through in priority order so the most
  // actionable blocker surfaces first.
  const disabledReason = $derived.by(() => {
    if (canSubmit) return null;
    if (isWaiting) return null;
    if (prompt.trim().length === 0) return 'noPrompt' as const;
    // Future-proofed slots — model picker / API key / rate limit can plug
    // in here when those states become visible to the panel.
    if (!settings.apiKey && !settings.MiniMaxApiKey) return 'noApiKey' as const;
    return null;
  });

  const charCount = $derived(prompt.length);
  const charRatio = $derived(charLimit > 0 ? charCount / charLimit : 0);
  const charColor = $derived(
    charRatio > 1
      ? 'text-rose-600 dark:text-rose-400'
      : charRatio >= 0.8
        ? 'text-amber-600 dark:text-amber-400'
        : 'text-zinc-400 dark:text-zinc-600',
  );

  function clearTimers() {
    if (toastTimer) { clearTimeout(toastTimer); toastTimer = null; }
    if (borderTimer) { clearTimeout(borderTimer); borderTimer = null; }
  }

  function flashSuccess() {
    clearTimers();
    showSuccessToast = true;
    borderTimer = setTimeout(() => { showSuccessToast = false; borderTimer = null; }, 600);
    toastTimer = setTimeout(() => { showSuccessToast = false; toastTimer = null; }, 3000);
  }

  function dismissError() {
    classified = null;
    taskFailureMessage = '';
    if (submitState === 'error') submitState = 'idle';
  }

  $effect(() => {
    if (!activeTaskId || currentTask.id !== activeTaskId) return;
    if (currentTask.status === 'running') {
      submitState = 'generating';
      return;
    }
    if (currentTask.status === 'failed') {
      taskFailureMessage = currentTask.summary || '生成失败，请重试';
      submitState = 'error';
      return;
    }
    if (currentTask.status === 'completed') {
      if (activeResult) {
        taskFailureMessage = '';
        classified = null;
        submitState = 'success';
        flashSuccess();
        setTimeout(() => { if (submitState === 'success') submitState = 'idle'; }, 600);
      } else if (activeFailedResult) {
        taskFailureMessage = activeFailedResult.error || '生成结束，但没有成功图片';
        submitState = 'error';
      } else {
        taskFailureMessage = '生成结束，但没有成功图片';
        submitState = 'error';
      }
    }
  });

  async function submit() {
    if (!canSubmit) return;
    classified = null;
    taskFailureMessage = '';

    // Resolve effective credentials + endpoint FIRST so the noKey check
    // sees the key that will actually hit the wire. For a MiniMax preset
    // this is `settings.MiniMaxApiKey` (or the legacy key as a fallback);
    // for an openai-compatible model it is `settings.apiKey`. Checking
    // `settings.apiKey` directly here would falsely block a user who has
    // only configured a MiniMax key.
    const params = resolveRequestParams(settings);
    if (!params.apiKey) {
      onNeedKey();
      return;
    }

    const submittedPrompt = prompt.trim();
    submitState = 'submitting';
    resetTask();

    try {
      // Use `params.*` directly — NOT `endpoint || params.endpoint` or
      // `apiKey || params.apiKey`. The `||` fallback would re-introduce
      // the bug where a MiniMax preset got routed to the legacy
      // codex.maynor1024.live endpoint with the legacy key (causing 429s
      // when the codex relay couldn't authorise the MiniMax-Image-01
      // model). GenerateButton uses the same direct-`effective.*` pattern.
      const res = await submitGenerateSingle({
        prompt: submittedPrompt,
        out_dir: settings.outputDir,
        endpoint: params.endpoint,
        model: params.model,
        api_key: params.apiKey,
        size: size || settings.size,
      });
      activeTaskId = res.task_id;
      activeOutDir = settings.outputDir;
      recordPrompt(submittedPrompt);
      onSubmitted?.({ taskId: res.task_id, prompt: submittedPrompt });
      applySnapshot({ id: res.task_id, status: 'running', progress: '开始生成...', results: [], summary: '' });
      onStarted(res.task_id);
      submitState = 'generating';
      textareaEl?.focus();
    } catch (e: any) {
      classified = classifyError(e);
      submitState = 'error';
    } finally {
      if (submitState === 'submitting') {
        // Should never land here (success/error paths reassign above), but
        // guard so we never strand on `submitting`.
        submitState = 'idle';
      }
    }
  }

  function applyHistory(idx: number) {
    const entry = promptHistory.items[idx];
    if (!entry) return;
    prompt = entry.prompt;
    queueMicrotask(() => textareaEl?.focus());
  }

  function toggleOutDir() {
    outDirOpen = !outDirOpen;
  }

  function closeOutDir() {
    outDirOpen = false;
  }

  // Click-outside dismissal for the output-dir popover. `mousedown` (not
  // `click`) so dragging-to-select inside the popover doesn't dismiss it
  // before the input commits its value.
  function onDocMouseDown(e: MouseEvent) {
    if (!outDirOpen) return;
    const t = e.target as Node | null;
    if (outDirAnchorEl && outDirAnchorEl.contains(t)) return;
    const popover = document.getElementById('single-out-dir-popover');
    if (popover && popover.contains(t)) return;
    outDirOpen = false;
  }

  function onKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      if (classified || taskFailureMessage) { e.preventDefault(); dismissError(); return; }
      if (outDirOpen) { e.preventDefault(); outDirOpen = false; return; }
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      submit();
      return;
    }
    // ↑ on empty textarea: recall the next history entry.
    // (A popover UI used to live here; we now do it inline via the
    // keyboard shortcut only — the toolbar stays clean.)
    if (e.key === 'ArrowUp' && prompt.length === 0 && promptHistory.items.length > 0) {
      e.preventDefault();
      const idx = historyCursor % promptHistory.items.length;
      historyCursor = (historyCursor + 1) % promptHistory.items.length;
      applyHistory(idx);
      return;
    }
  }

  onMount(() => {
    window.addEventListener('mousedown', onDocMouseDown);
    return () => window.removeEventListener('mousedown', onDocMouseDown);
  });
</script>

<!--
  Big prompt card: matches the reference (rounded, + icon on left, large textarea).

  Note: no `overflow-hidden` here on purpose. The bottom chip row contains
  the ModelDropdown, whose popover is position: absolute and extends
  beyond the card edge; an outer overflow-hidden would clip it. The
  bottom sections that need visual background clipping (chip row,
  progress strip, result) carry their own `rounded-b-xl` instead.
-->
<div class="rounded-xl border bg-white dark:bg-zinc-950 shadow-sm transition-colors duration-150
            {showSuccessToast
              ? 'border-emerald-500/40 dark:border-emerald-500/40'
              : 'border-zinc-200 dark:border-zinc-800'}">
  <!--
    Top bar — directory settings live at the top of the card now (not in a
    bottom-hint line). This is the only configuration surface left on the
    single-mode prompt card after commit 2's ConfigPanel removal; placing
    it up here makes the active output dir obvious before the user starts
    typing. The keyboard-shortcut / history hints that used to share the
    bottom-hint line are gone — the reference-industry screenshots show
    a much terser footer, and those affordances can be discovered via
    tooltips / power-user convention.
  -->
  <div class="flex items-center gap-2 px-4 py-2 border-b border-zinc-100 dark:border-zinc-900 bg-zinc-50/50 dark:bg-zinc-900/30 rounded-t-xl">
    <span class="relative inline-flex items-center">
      <button
        type="button"
        bind:this={outDirAnchorEl}
        onclick={toggleOutDir}
        aria-haspopup="dialog"
        aria-expanded={outDirOpen}
        aria-label="更改输出目录"
        title="点击更改输出目录"
        class="inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
      >
        <FolderOpen size="13" strokeWidth={1.75} aria-hidden="true" />
        <span>输出到 <span class="font-mono text-zinc-700 dark:text-zinc-300">{settings.outputDir}/</span></span>
      </button>
      {#if outDirOpen}
        <div
          id="single-out-dir-popover"
          role="dialog"
          aria-label="输出目录设置"
          class="absolute left-0 top-full mt-1.5 z-30 w-72 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-lg p-3 animate-[fadein_120ms_ease-out]"
        >
          <OutputDirPicker label="输出目录" pickerAriaLabel="选择目录（弹窗）" />
        </div>
      {/if}
    </span>
  </div>

  <div class="flex items-stretch">
    <!-- Main textarea -->
    <div class="flex-1 min-w-0 relative">
      <textarea
        bind:this={textareaEl}
        bind:value={prompt}
        onkeydown={onKeydown}
        rows="5"
        placeholder={t('singlePrompt.placeholder')}
        class="block w-full resize-none bg-transparent px-2 py-4 pr-24 pb-7 text-[15px] leading-relaxed text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none"
      ></textarea>

      <!-- Success toast: CheckCircle2 + label, fades after 3s -->
      {#if showSuccessToast}
        <div class="absolute right-2 top-2 inline-flex items-center gap-1 px-2 py-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-medium animate-[fadein_180ms_ease-out]">
          <CheckCircle2 size="12" strokeWidth={2} />
          {t('singlePrompt.toast.success')}
        </div>
      {/if}

      <!-- Char counter (bottom-right of textarea) -->
      <div class="absolute right-2 bottom-1 flex items-center gap-1 text-[10px] tabular-nums {charColor}">
        <span>{charCount}</span>
        <span class="opacity-60">/</span>
        <span>{charLimit}</span>
      </div>
    </div>
  </div>

  <!-- Error block — sits between textarea and bottom chip row -->
  {#if classified || taskFailureMessage}
    <div
      role="alert" aria-live="assertive"
      class="mx-3 my-2 rounded-md border border-rose-200 dark:border-rose-900/60 bg-rose-50/60 dark:bg-rose-950/20 px-3 py-2.5 flex items-start gap-2"
    >
      <AlertCircle size="14" strokeWidth={2} class="text-rose-600 dark:text-rose-400 mt-0.5 shrink-0" />
      <div class="flex-1 min-w-0">
        <div class="flex items-center gap-2 mb-0.5">
          <span class="text-sm font-medium text-rose-700 dark:text-rose-300">
            {classified ? t(`singlePrompt.error.${classified.type}.title`) : '生成失败'}
          </span>
          {#if classified}
            <span class="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-medium
                         {classified.type === 'network' ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300' : ''}
                         {classified.type === 'auth' ? 'bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300' : ''}
                         {classified.type === 'validation' ? 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300' : ''}
                         {classified.type === 'backend' ? 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300' : ''}
                         {classified.type === 'unknown' ? 'bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300' : ''}">
              {errorTypeLabel(classified.type)}
            </span>
          {/if}
        </div>
        <p class="text-xs text-rose-700/90 dark:text-rose-300/90">
          {classified ? t(`singlePrompt.error.${classified.type}.desc`) : taskFailureMessage}
        </p>
        {#if classified && classified.message && classified.message !== t(`singlePrompt.error.${classified.type}.desc`)}
          <p class="mt-1 text-2xs text-rose-700/70 dark:text-rose-300/70 font-mono truncate" title={classified.message}>
            {classified.message}
          </p>
        {/if}
      </div>
      <div class="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onclick={submit}
          class="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/40 transition-colors"
        >
          <RotateCw size="11" strokeWidth={2} />
          {t('singlePrompt.btn.error')}
        </button>
        <button
          type="button"
          onclick={dismissError}
          aria-label="关闭错误提示"
          class="w-6 h-6 grid place-items-center rounded-md text-rose-700/70 dark:text-rose-300/70 hover:bg-rose-100 dark:hover:bg-rose-900/40 transition-colors"
        >
          <X size="11" strokeWidth={2} />
        </button>
      </div>
    </div>
  {/if}

  <!-- Bottom chip row: model picker · size chips · generate. The
       rounded-b-xl keeps the chip-row background visually clipped to
       the card's bottom corners WITHOUT using overflow-hidden.

       The model picker is a compact ModelDropdown (variant='toolbar').
       The popover exposes the two presets + a custom-id row + a
       "前往设置" link that opens SettingsDialog via onOpenSettings.
       SettingsDialog (endpoint + key config) is the only configuration
       surface — single mode now has a single model-selection point
       instead of duplicating it on the prompt card and in the summary
       card.

       The optional filename input and the history popover trigger
       were also removed: filenames are auto-generated by the backend,
       and history is now keyboard-only (↑ on an empty textarea).
       The reference industry's prompt inputs are even more minimal
       (one row, one button) — this is a step in that direction. -->
  <div
    data-testid="single-prompt-toolbar"
    class="flex flex-wrap sm:flex-nowrap items-center gap-x-2 gap-y-2 px-4 py-2.5 border-t border-zinc-100 dark:border-zinc-900 bg-zinc-50/50 dark:bg-zinc-900/30 rounded-b-xl"
  >
    <!-- Model picker (compact, toolbar variant). The popover carries an
         "前往设置" link that funnels to SettingsDialog via onOpenSettings
         — endpoint + key config stay in the header, not here. -->
    <ModelDropdown
      value={settings.model}
      onChange={(v) => (settings.model = v)}
      size="compact"
      variant="toolbar"
      onOpenSettings={onOpenSettings}
    />

    <div class="inline-flex items-center gap-1 p-0.5 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
      {#each sizeChips as s (s.value)}
        <button
          type="button"
          onclick={() => (settings.size = s.value)}
          class="text-xs font-mono tabular-nums px-2 py-0.5 rounded transition-colors
                 {size === s.value
                   ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                   : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'}"
          title={s.value}
        >
          {s.label}
        </button>
      {/each}
    </div>

    <div class="w-full sm:w-auto sm:ml-auto flex items-center justify-end gap-2">
      <!-- Six-state submit button — solid brand CTA when ready, dedicated
           states for submitting / success / error. The visible text is
           preserved for the test contract (see SinglePromptPanel.test.ts). -->
      <div data-testid="single-prompt-cta-stack" class="w-full sm:w-auto flex flex-col items-stretch sm:items-end gap-1">
        <!-- Disabled-reason chip — appears above the button only when the CTA
             is blocked by a missing prerequisite and the request isn't
             already in flight. Carries the same message to screen readers
             via aria-describedby on the button itself. -->
        {#if disabledReason}
          <span
            id="single-prompt-cta-reason"
            role="status"
            class="inline-flex items-center gap-1.5 px-2 py-1 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 ring-1 ring-amber-400/30 text-xs font-medium"
          >
            <AlertTriangle size="11" strokeWidth={2} aria-hidden="true" />
            {t('singlePrompt.btn.disabled', undefined, { reason: t(`singlePrompt.btn.reason.${disabledReason}`) })}
          </span>
        {/if}
        <button
          type="button"
          onclick={submit}
          disabled={!canSubmit}
          aria-busy={isWaiting}
          aria-describedby={disabledReason ? 'single-prompt-cta-reason' : undefined}
          aria-label={isWaiting
            ? (submitState === 'submitting' ? t('singlePrompt.btn.submitting') : '生成中')
            : t('singlePrompt.btn.idle')}
          class="relative overflow-hidden group inline-flex items-center justify-center gap-1.5
                 px-4 py-1.5 rounded-lg text-sm font-semibold
                 transition-all duration-200
                 {submitState === 'success'
                   ? 'bg-emerald-600 dark:bg-emerald-500 text-white shadow-sm scale-spring'
                   : submitState === 'error'
                     ? 'bg-rose-600 dark:bg-rose-500 text-white shadow-sm shake-x'
                     : isWaiting
                       ? 'btn-brand cursor-progress'
                       : canSubmit
                         ? 'btn-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-zinc-950'
                         : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-400 dark:text-zinc-600 cursor-not-allowed border border-zinc-200/60 dark:border-zinc-800/60'}"
        >
          {#if isWaiting}
            <Loader2 size="13" class="relative spin-smooth" />
            <span class="relative">{submitState === 'submitting' ? t('singlePrompt.btn.submitting') : '生成中'}</span>
            <!-- Polite live-region announcement for assistive tech — mirrors
                 the visible label so SR users hear "Submitting…" / "生成中"
                 when the click transitions the button into the busy state. -->
            <span class="sr-only" aria-live="polite">{submitState === 'submitting' ? t('singlePrompt.btn.submitting') : '生成中'}</span>
          {:else if submitState === 'success'}
            <Check size="13" strokeWidth={2.5} class="relative" />
            <span class="relative">{t('singlePrompt.btn.success')}</span>
          {:else if submitState === 'error'}
            <AlertCircle size="13" strokeWidth={2} class="relative" />
            <span class="relative">{t('singlePrompt.btn.error')}</span>
          {:else}
            <Sparkles size="13" strokeWidth={2} class="relative" />
            <span class="relative">{t('singlePrompt.btn.idle')}</span>
          {/if}
        </button>
      </div>
    </div>
  </div>

  {#if activeTaskRunning}
    <!-- Live single-image progress. Quiet neutral surface + spinner. -->
    <div class="relative overflow-hidden rounded-b-xl border-t border-zinc-100 dark:border-zinc-900
                bg-zinc-50 dark:bg-zinc-900/40
                px-4 py-4">
      <div class="flex items-center gap-2 text-sm font-medium text-zinc-700 dark:text-zinc-300">
        <Loader2 size="14" class="spin-smooth" />
        <span>正在生成图片，请稍候…</span>
      </div>
      <div class="mt-2.5 h-1 rounded-full bg-zinc-100 dark:bg-zinc-900 overflow-hidden">
        <div class="relative h-full w-1/2 bg-zinc-400 dark:bg-zinc-600 rounded-full progress-pulse"></div>
      </div>
      <p class="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">
        完成后会直接显示在这里，下方画廊也会自动刷新。
      </p>
    </div>
  {:else if activeResult}
    <div class="rounded-b-xl overflow-hidden border-t border-zinc-100 dark:border-zinc-900 bg-zinc-50/60 dark:bg-zinc-900/20 px-4 py-4">
      <div class="flex items-center justify-between gap-3 mb-2">
        <span class="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 size="13" strokeWidth={2} />
          生成完成
        </span>
        <span class="text-2xs font-mono text-zinc-400 dark:text-zinc-600 truncate" title={activeResult.filename}>{activeResult.filename}</span>
      </div>
      <img
        src={activeImageUrl}
        alt={activeResult.filename}
        class="w-full max-h-[420px] object-contain rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950"
      />
    </div>
  {/if}
</div>

<style>
  @keyframes fadein {
    from { opacity: 0; transform: translateY(-2px); }
    to   { opacity: 1; transform: translateY(0); }
  }
</style>