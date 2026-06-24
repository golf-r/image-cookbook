<script lang="ts">
  import { onMount } from 'svelte';
  import ThemeToggle from './ThemeToggle.svelte';
  import { Settings } from 'lucide-svelte';
  import { currentTask } from '../stores/task.svelte';
  import {
    settings,
    MODEL_PRESETS,
    PROVIDER_ACCENT,
    resolveRequestParamsFor,
  } from '../stores/settings.svelte';
  import { t } from '../i18n/strings.svelte';

  interface Props {
    onOpenSettings: () => void;
    /** When false, the mini-progress capsule is never rendered regardless of
     *  task state. Defaults to true so existing call sites get the upgrade
     *  for free; switch off from a parent that wants a quieter header. */
    showMiniProgress?: boolean;
  }

  let { onOpenSettings, showMiniProgress = true }: Props = $props();

  // ---- breakpoint tracking -------------------------------------------------
  // SSR has no window/matchMedia, so initial values are conservative (false)
  // and we sync the real viewport width on mount. Listening to `change` keeps
  // it in step with devtools resizes and device rotation.
  let mdBreak = $state(false);
  let lgBreak = $state(false);

  onMount(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mdQuery = window.matchMedia('(min-width: 768px)');
    const lgQuery = window.matchMedia('(min-width: 1024px)');
    const sync = () => {
      mdBreak = mdQuery.matches;
      lgBreak = lgQuery.matches;
    };
    sync();
    mdQuery.addEventListener('change', sync);
    lgQuery.addEventListener('change', sync);
    return () => {
      mdQuery.removeEventListener('change', sync);
      lgQuery.removeEventListener('change', sync);
    };
  });

  // ---- mini progress capsule ----------------------------------------------
  // Same dot semantics as StatusBar, just remapped to Tailwind classes so
  // motion-reduce can disable the running pulse without a custom style block.
  const miniDotCls = $derived(
    currentTask.status === 'running'
      ? 'bg-zinc-700 dark:bg-zinc-300 animate-pulse motion-reduce:animate-none'
      : currentTask.status === 'completed'
        ? 'bg-emerald-500'
        : currentTask.status === 'failed'
          ? 'bg-rose-500'
          : 'bg-zinc-400 dark:bg-zinc-600'
  );

  const miniLabel = $derived(
    currentTask.status === 'running'
      ? t('header.progress.label.running')
      : currentTask.status === 'completed'
        ? t('header.progress.label.completed')
        : currentTask.status === 'failed'
          ? t('header.progress.label.failed')
          : t('header.progress.label.paused')
  );

  const miniPct = $derived(
    currentTask.total > 0
      ? Math.min(100, Math.round((currentTask.completed / currentTask.total) * 100))
      : 0
  );

  // Render only when not idle and `showMiniProgress` is on.
  const miniProgressVisible = $derived(showMiniProgress && currentTask.status !== 'idle');

  // Completed tasks auto-fade after 5s; a new task (status moves away from
  // `completed`) resets the flag so the capsule reappears.
  let progressFaded = $state(false);
  let fadeTimer: ReturnType<typeof setTimeout> | null = null;

  $effect(() => {
    // Touch status so this effect re-runs on every transition.
    const status = currentTask.status;
    if (status === 'completed') {
      progressFaded = false;
      if (fadeTimer !== null) clearTimeout(fadeTimer);
      fadeTimer = setTimeout(() => {
        progressFaded = true;
      }, 5000);
    } else {
      progressFaded = false;
      if (fadeTimer !== null) {
        clearTimeout(fadeTimer);
        fadeTimer = null;
      }
    }
  });

  // ---- provider chip + 齿轮 -----------------------------------------------
  const providerPreset = $derived(
    MODEL_PRESETS.find((p) => p.value === settings.model) ?? null
  );
  const provider = $derived(providerPreset?.provider ?? 'openai-compatible');
  const accent = $derived(PROVIDER_ACCENT[provider]);
  const modelLabel = $derived(providerPreset?.label ?? settings.model);
  const keyPresent = $derived(
    resolveRequestParamsFor(settings.model, settings).apiKey.trim().length > 0
  );
</script>

<header class="sticky top-0 z-30 h-12 flex items-center justify-between px-5 md:px-8
               border-b border-zinc-200 dark:border-zinc-800
               bg-white/90 dark:bg-zinc-950/90 backdrop-blur supports-[backdrop-filter]:bg-white/70 dark:supports-[backdrop-filter]:bg-zinc-950/70">
  <!-- Left: brand -->
  <div class="flex items-center gap-2.5 min-w-0">
    <div class="w-5 h-5 rounded-[5px] bg-zinc-900 dark:bg-zinc-100 grid place-items-center">
      <span class="block w-2 h-2 rounded-[2px] bg-white dark:bg-zinc-900"></span>
    </div>
    <span class="text-sm font-medium tracking-tight text-zinc-900 dark:text-zinc-100">imgTest</span>
    <span class="hidden md:inline text-zinc-300 dark:text-zinc-700">·</span>
    <span class="hidden md:inline text-xs text-zinc-500 dark:text-zinc-400 tracking-tight">
      图像批量生成工作台
    </span>
  </div>

  <!-- Right: mini progress · provider chip · kbd hint · theme -->
  <div class="flex items-center gap-1.5">
    {#if miniProgressVisible && mdBreak && !progressFaded}
      <div
        role="status"
        aria-live="polite"
        class="inline-flex items-center gap-2 px-2.5 py-1 rounded-full border border-zinc-200 dark:border-zinc-800 bg-white/60 dark:bg-zinc-950/60"
      >
        <span aria-hidden="true" class="w-1.5 h-1.5 rounded-full {miniDotCls}"></span>
        <span class="text-2xs font-medium text-zinc-700 dark:text-zinc-300 tabular-nums">{miniLabel}</span>
        {#if currentTask.total > 0}
          <span class="text-2xs text-zinc-400 dark:text-zinc-600 tabular-nums">
            {currentTask.completed}/{currentTask.total}
            <span class="ml-0.5">{t('header.progress.unit')}</span>
          </span>
          <div class="h-[3px] rounded-full bg-zinc-100 dark:bg-zinc-900 overflow-hidden w-[80px]">
            <div
              role="progressbar"
              aria-valuemin="0"
              aria-valuemax={currentTask.total}
              aria-valuenow={currentTask.completed}
              aria-label="任务进度"
              class="h-full bg-zinc-900 dark:bg-zinc-100 transition-all duration-300 motion-reduce:transition-none"
              style="width: {miniPct}%"
            ></div>
          </div>
        {/if}
      </div>
    {/if}

    <!-- Provider chip + 齿轮: a single button that shows the active model and
         a key-status dot; the gear swatch is a sibling visual that stays
         inside the same click target so aria-label="设置" still applies. -->
    <button
      type="button"
      onclick={onOpenSettings}
      aria-label="设置"
      class="inline-flex items-center gap-1.5 pl-2 pr-1.5 py-1 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
    >
      <span aria-hidden="true" class="w-[3px] h-3 rounded-full {accent.stripe}"></span>
      <span class="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate max-w-[10rem]">{modelLabel}</span>
      <span
        aria-hidden="true"
        class="w-1.5 h-1.5 rounded-full {keyPresent ? 'bg-emerald-500' : 'bg-rose-500'}"
      ></span>
      <span class="sr-only">{keyPresent ? t('header.provider.aria.keySet') : t('header.provider.aria.keyMissing')}</span>
      <span
        aria-hidden="true"
        class="w-7 h-7 grid place-items-center rounded text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors duration-150"
      >
        <Settings size="15" strokeWidth={1.75} />
      </span>
    </button>

    {#if lgBreak}
      <span class="hidden lg:inline-flex items-center gap-1 text-2xs tracking-[0.18em] uppercase text-zinc-400 dark:text-zinc-600">
        {t('header.kbdHint')}
      </span>
    {/if}

    <ThemeToggle />
  </div>
</header>