<script lang="ts">
  import { Dialog } from 'bits-ui';
  import { settings, resetSettings, MODEL_PRESETS, PROVIDER_ACCENT, MINIMAX } from '../stores/settings.svelte';
  import { X, Eye, EyeOff, RotateCcw } from 'lucide-svelte';
  import { t } from '../i18n/strings.svelte';

  let { open = $bindable(false) } = $props<{ open: boolean }>();

  // Independent show/hide flag per preset value. Two presets today, but
  // the dialog must keep working when a third is added without leaking
  // the visibility state across rows.
  let showKeyByPreset: Record<string, boolean> = $state({});

  function toggleKey(value: string): void {
    showKeyByPreset[value] = !showKeyByPreset[value];
  }

  function handleClose(): void {
    open = false;
  }

  // Per-row field accessors. Going through explicit switches (rather than
  // `settings[row.endpointKey]`) keeps Svelte 5's $state proxy tracking
  // happy AND pins the wire between each preset and its backing field
  // in one place — no stringly-typed dynamic index.
  function endpointOf(row: ModelRow): string {
    return row.endpointKey === 'MiniMaxEndpoint' ? settings.MiniMaxEndpoint : settings.endpoint;
  }
  function setEndpoint(row: ModelRow, v: string): void {
    if (row.endpointKey === 'MiniMaxEndpoint') settings.MiniMaxEndpoint = v;
    else settings.endpoint = v;
  }
  function apiKeyOf(row: ModelRow): string {
    return row.apiKeyKey === 'MiniMaxApiKey' ? settings.MiniMaxApiKey : settings.apiKey;
  }
  function setApiKey(row: ModelRow, v: string): void {
    if (row.apiKeyKey === 'MiniMaxApiKey') settings.MiniMaxApiKey = v;
    else settings.apiKey = v;
  }

  // Per-row readiness status. We deliberately judge each preset against
  // *its own* endpoint/apiKey fields (not the resolved `effectiveKey`),
  // because the chip describes what the user has actually typed into
  // this row's inputs — not whether the other row's key would cover for
  // it at submit time.
  type RowStatus = 'ready' | 'missing-key' | 'missing-endpoint';

  function statusOf(row: ModelRow): RowStatus {
    const ep = endpointOf(row).trim();
    const key = apiKeyOf(row).trim();
    if (!ep) return 'missing-endpoint';
    if (!key) return 'missing-key';
    return 'ready';
  }

  // Inline indicator colour for a per-row input. The 6px dot sits inside
  // the right edge of the input — emerald when filled, zinc-300 when
  // empty. Decorative (aria-hidden), real status is the section chip.
  function dotClass(v: string): string {
    return v.trim().length > 0
      ? 'bg-emerald-500'
      : 'bg-zinc-300 dark:bg-zinc-700';
  }

  // Current-model summary row. The header advertises which preset the
  // page is wired to so the user knows which row actually matters.
  const currentPreset = $derived(MODEL_PRESETS.find((p) => p.value === settings.model));
  const currentIsKnown = $derived(!!currentPreset);
</script>

<script lang="ts" module>
  import { MODEL_PRESETS as PRESETS, MINIMAX as MM } from '../stores/settings.svelte';
  import { Sparkles, Atom } from 'lucide-svelte';
  import type { ComponentType } from 'svelte';

  export type ModelRow = {
    value: string;
    label: string;
    provider: 'MiniMax' | 'openai-compatible';
    icon: ComponentType;
    endpointKey: 'endpoint' | 'MiniMaxEndpoint';
    apiKeyKey: 'apiKey' | 'MiniMaxApiKey';
    defaultEndpoint: string;
  };

  // Built once at module load from MODEL_PRESETS, not hard-coded, so the
  // dialog auto-adapts when a preset is added or removed. The field
  // mapping (preset -> store field) is the single source of truth for
  // which settings key backs which row.
  const ICONS: Record<string, ComponentType> = { 'gpt-image-2': Sparkles, [MM.displayName]: Atom };

  export const MODEL_ROWS: ReadonlyArray<ModelRow> = PRESETS.map((p) => ({
    value: p.value,
    label: p.label,
    provider: p.provider,
    icon: ICONS[p.value] ?? p.icon,
    endpointKey: p.provider === 'MiniMax' ? 'MiniMaxEndpoint' : 'endpoint',
    apiKeyKey: p.provider === 'MiniMax' ? 'MiniMaxApiKey' : 'apiKey',
    defaultEndpoint: p.provider === 'MiniMax' ? MM.endpoint : 'https://codex.maynor1024.live/v1/images/generations',
  }));
</script>

<Dialog.Root bind:open>
  <Dialog.Portal>
    <Dialog.Overlay class="fixed inset-0 z-50 bg-zinc-950/55 backdrop-blur-md data-[state=open]:animate-in data-[state=open]:fade-in data-[state=closed]:animate-out data-[state=closed]:fade-out" />
    <Dialog.Content
      class="fixed left-1/2 top-1/2 z-50 w-[94vw] max-w-lg -translate-x-1/2 -translate-y-1/2
             max-h-[88vh] overflow-y-auto
             rounded-lg bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 shadow-2xl
             data-[state=open]:animate-in data-[state=open]:fade-in data-[state=open]:zoom-in-95
             data-[state=closed]:animate-out data-[state=closed]:fade-out data-[state=closed]:zoom-out-95"
    >
      <div class="flex items-center justify-between px-5 py-3 border-b border-zinc-200 dark:border-zinc-800">
        <Dialog.Title class="text-sm font-medium text-zinc-900 dark:text-zinc-100">{t('settings.title')}</Dialog.Title>
        <Dialog.Close class="w-7 h-7 grid place-items-center rounded text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors duration-150">
          <X size={14} strokeWidth={1.75} />
        </Dialog.Close>
      </div>

      <div class="p-5 space-y-4">
        <p class="text-xs text-zinc-500 dark:text-zinc-400">
          {t('settings.desc')}
        </p>

        <!-- Current-model summary. Sits between the hint paragraph and the
             per-row sections so users immediately see which row "counts"
             before they start editing. ~32px tall, neutral zinc so it
             doesn't pull the eye away from the actual controls. -->
        <div
          data-testid="settings-current-model-summary"
          class="flex items-center gap-2 h-8 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/40"
        >
          <span class="text-2xs tracking-wide uppercase text-zinc-500 dark:text-zinc-400 shrink-0">{t('settings.currentModel')}</span>
          <span class="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
            {currentIsKnown ? currentPreset!.label : (settings.model || t('settings.modelUnset'))}
          </span>
          <span class="ml-auto inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 shrink-0">
            {t('settings.inUse')}
          </span>
        </div>

        {#each MODEL_ROWS as row (row.value)}
          {@const Icon = row.icon}
          {@const accent = PROVIDER_ACCENT[row.provider]}
          {@const showKey = !!showKeyByPreset[row.value]}
          {@const status = statusOf(row)}
          {@const isCurrent = row.value === settings.model}
          {@const epValue = endpointOf(row)}
          {@const keyValue = apiKeyOf(row)}
          <section
            class="rounded-lg border overflow-hidden transition-colors duration-150
                   {isCurrent
                     ? 'border-zinc-900 dark:border-zinc-100'
                     : 'border-zinc-200 dark:border-zinc-800'}"
            aria-labelledby={`settings-row-${row.value}`}
          >
            <header class="flex items-center gap-2 px-3 py-2 bg-zinc-50 dark:bg-zinc-900/40 border-b border-zinc-200 dark:border-zinc-800">
              <span class="w-1 self-stretch {accent.stripe}" aria-hidden="true"></span>
              <Icon size={13} strokeWidth={1.75} class={accent.text} />
              <h3 id={`settings-row-${row.value}`} class="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                {row.label}
              </h3>
              <span class="inline-flex items-center px-1.5 py-px rounded text-[10px] font-medium {accent.chip}">
                {row.provider}
              </span>
              <!-- Per-row readiness chip. Three states; colour-only is
                   not enough — each chip carries a short Chinese label
                   so the meaning survives a greyscale screenshot. -->
              <span
                data-testid={`settings-row-status-${row.value}`}
                data-status={status}
                class="ml-auto inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-medium
                       {status === 'ready'
                         ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                         : status === 'missing-key'
                           ? 'bg-amber-500/10 text-amber-700 dark:text-amber-400'
                           : 'bg-rose-500/10 text-rose-700 dark:text-rose-400'}"
              >
                {status === 'ready' ? t('settings.status.ready') : status === 'missing-key' ? t('settings.status.missingKey') : t('settings.status.missingEndpoint')}
              </span>
            </header>

            <div class="p-3 space-y-2.5">
              <label class="block">
                <span class="text-xs text-zinc-500 dark:text-zinc-400 mb-1 block">{t('settings.endpointLabel')}</span>
                <div class="relative">
                  <input
                    value={epValue}
                    oninput={(e) => setEndpoint(row, (e.currentTarget as HTMLInputElement).value)}
                    placeholder={row.defaultEndpoint}
                    aria-label={t('settings.endpointAria', undefined, { label: row.label })}
                    class="w-full rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 pl-2.5 pr-4 py-1.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[var(--ring)] focus:border-zinc-900 dark:focus:border-zinc-100 transition-colors duration-150"
                  />
                  <!-- Inline fill indicator. Positioned just inside the
                       right edge so it never collides with placeholder
                       text, and pulled out of the padding budget. -->
                  <span
                    aria-hidden="true"
                    data-testid={`settings-input-dot-${row.value}-endpoint`}
                    class="absolute right-1.5 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full pointer-events-none {dotClass(epValue)}"
                  ></span>
                </div>
              </label>
              <label class="block">
                <span class="text-xs text-zinc-500 dark:text-zinc-400 mb-1 block">{t('settings.apiKeyLabel')}</span>
                <div class="relative">
                  <input
                    type={showKey ? 'text' : 'password'}
                    value={keyValue}
                    oninput={(e) => setApiKey(row, (e.currentTarget as HTMLInputElement).value)}
                    placeholder="sk-..."
                    aria-label={t('settings.apiKeyAria', undefined, { label: row.label })}
                    class="w-full rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 pl-2.5 pr-8 py-1.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[var(--ring)] focus:border-zinc-900 dark:focus:border-zinc-100 transition-colors duration-150"
                  />
                  <span
                    aria-hidden="true"
                    data-testid={`settings-input-dot-${row.value}-apikey`}
                    class="absolute right-8 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full pointer-events-none {dotClass(keyValue)}"
                  ></span>
                  <button
                    type="button"
                    onclick={() => toggleKey(row.value)}
                    class="absolute right-1 top-1/2 -translate-y-1/2 w-6 h-6 grid place-items-center rounded text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors duration-150"
                    aria-label={showKey ? t('settings.hideKeyAria', undefined, { label: row.label }) : t('settings.showKeyAria', undefined, { label: row.label })}
                    title={showKey ? t('settings.hideKeyTitle') : t('settings.showKeyTitle')}
                  >
                    {#if showKey}
                      <EyeOff size={12} strokeWidth={1.75} />
                    {:else}
                      <Eye size={12} strokeWidth={1.75} />
                    {/if}
                  </button>
                </div>
              </label>
            </div>
          </section>
        {/each}

        <p class="text-2xs text-zinc-400 dark:text-zinc-600">{t('settings.footer')}</p>
      </div>

      <!-- Footer action row. Three buttons, mobile-friendly wrap, primary
           "完成" on the right. "Cmd/Ctrl + Enter" submit is wired through
           a form so the keyboard shortcut hits the right primary action
           (and not, say, the "reset" link). -->
      <form
        method="dialog"
        onsubmit={(e) => { e.preventDefault(); handleClose(); }}
        class="flex flex-wrap items-center justify-between gap-2 px-5 py-3 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/30 rounded-b-lg"
      >
        <button
          type="button"
          onclick={resetSettings}
          class="inline-flex items-center gap-1.5 text-xs text-zinc-500 hover:text-rose-600 dark:hover:text-rose-400 transition-colors duration-150"
        >
          <RotateCcw size={12} strokeWidth={1.75} />
          {t('settings.reset')}
        </button>

        <div class="flex items-center gap-2 ml-auto">
          <Dialog.Close
            type="button"
            class="px-3 py-1.5 rounded-md text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/60 dark:hover:bg-zinc-800 transition-colors duration-150"
          >
            {t('settings.cancel')}
          </Dialog.Close>
          <div class="inline-flex items-center gap-1.5">
            <button
              type="submit"
              data-testid="settings-done"
              class="px-3 py-1.5 rounded-md bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium hover:bg-zinc-800 dark:hover:bg-white transition-colors duration-150"
            >
              {t('settings.done')}
            </button>
            <span class="hidden sm:inline-flex items-center gap-0.5 text-[10px] text-zinc-400 dark:text-zinc-600 font-mono">
              <kbd class="font-mono px-1 py-px rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">Esc</kbd>
              <span class="opacity-50">·</span>
              <kbd class="font-mono px-1 py-px rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">⌘/Ctrl</kbd>
              <span>+</span>
              <kbd class="font-mono px-1 py-px rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">Enter</kbd>
            </span>
          </div>
        </div>
      </form>
    </Dialog.Content>
  </Dialog.Portal>
</Dialog.Root>