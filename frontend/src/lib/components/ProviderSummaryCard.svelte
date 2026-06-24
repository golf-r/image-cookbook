<script lang="ts">
  import type { ComponentType } from 'svelte';
  import { settings, MODEL_PRESETS, MINIMAX, resolveRequestParamsFor, PROVIDER_ACCENT } from '../stores/settings.svelte';
  import { maskKey } from '../util/keys';
  import { KeyRound } from 'lucide-svelte';

  interface Props {
    onNeedApiKey?: (provider: 'MiniMax' | 'openai-compatible') => void;
    variant?: 'inline' | 'card';
  }

  let {
    onNeedApiKey,
    variant = 'card',
  }: Props = $props();

  type RowData = {
    label: string;
    value: string;
    provider: 'MiniMax' | 'openai-compatible';
    icon: ComponentType;
    endpoint: string;
    keyPresent: boolean;
    maskedKey: string;
    displayName: string;
  };

  const rows: RowData[] = $derived(
    MODEL_PRESETS.map((preset) => {
      const params = resolveRequestParamsFor(preset.value, settings);
      const apiKey = params.apiKey ?? '';
      return {
        label: preset.label,
        value: preset.value,
        provider: preset.provider,
        icon: preset.icon,
        endpoint: params.endpoint,
        keyPresent: apiKey.trim().length > 0,
        maskedKey: maskKey(apiKey),
        displayName: preset.provider === 'MiniMax' ? MINIMAX.displayName : preset.label,
      };
    }),
  );

  const activeValue = $derived(settings.model);

  function activateRow(value: string) {
    settings.model = value;
  }

  function onCtaClick(e: MouseEvent, provider: 'MiniMax' | 'openai-compatible') {
    e.stopPropagation();
    onNeedApiKey?.(provider);
  }

  function onCtaKeydown(e: KeyboardEvent, provider: 'MiniMax' | 'openai-compatible') {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      onNeedApiKey?.(provider);
    }
  }
</script>

<section
  aria-labelledby="provider-summary-heading"
  class="space-y-2 {variant === 'card' ? 'rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-4' : ''}"
>
  <h3 id="provider-summary-heading" class="text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
    当前可用 provider
  </h3>

  <div class="space-y-2">
    {#each rows as row (row.value)}
      {@const accent = PROVIDER_ACCENT[row.provider]}
      {@const isActive = row.value === activeValue}
      {@const Icon = row.icon}
      <button
        type="button"
        aria-current={isActive ? 'true' : undefined}
        aria-label={`选择 ${row.label} 模型`}
        onclick={() => activateRow(row.value)}
        class="group relative w-full text-left rounded-lg border bg-white dark:bg-zinc-950 pl-4 pr-3 py-2 transition-colors duration-150
               {isActive
                 ? 'ring-1 ring-zinc-900 dark:ring-zinc-100 border-zinc-900 dark:border-zinc-100 bg-zinc-50 dark:bg-zinc-900/40'
                 : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'}"
      >
        <span aria-hidden="true" class="absolute left-0 top-0 bottom-0 w-[3px] rounded-l-md {accent.stripe}"></span>

        <div class="flex items-center gap-2 min-w-0">
          <Icon size={13} strokeWidth={1.75} class="shrink-0 {accent.text}" />
          <span class="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">{row.label}</span>
          <span class="text-2xs text-zinc-400 dark:text-zinc-600 shrink-0">{row.provider === 'MiniMax' ? 'MiniMax' : 'openai-compatible'}</span>
          {#if isActive}
            <span class="ml-auto inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 shrink-0">
              当前
            </span>
          {/if}
        </div>

        <div class="mt-1 ml-[20px] space-y-0.5 min-w-0">
          <div class="font-mono text-2xs text-zinc-500 dark:text-zinc-400 truncate" title={row.endpoint}>
            {row.endpoint}
          </div>
          <div class="flex items-center gap-1.5 text-2xs text-zinc-500 dark:text-zinc-400">
            <span class="font-mono shrink-0">密钥:</span>
            {#if row.keyPresent}
              <span class="font-mono truncate" title="已设置">{row.maskedKey}</span>
              <span class="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-medium {accent.chip} shrink-0">
                已设置
              </span>
            {:else}
              <span class="font-mono text-rose-600 dark:text-rose-400">未设置</span>
              <span class="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-rose-500/10 text-rose-700 dark:text-rose-300 shrink-0">
                未设置
              </span>
              <span
                role="button"
                tabindex="0"
                aria-label={`前往设置填入 ${row.displayName} 密钥`}
                onclick={(e) => onCtaClick(e, row.provider)}
                onkeydown={(e) => onCtaKeydown(e, row.provider)}
                class="ml-auto inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-2xs font-medium border border-amber-300/60 dark:border-amber-700/40 text-amber-700 dark:text-amber-300 bg-amber-50/60 dark:bg-amber-950/30 hover:bg-amber-100/60 dark:hover:bg-amber-900/30 transition-colors duration-150 cursor-pointer shrink-0"
              >
                <KeyRound size="10" strokeWidth={1.75} />
                前往设置
              </span>
            {/if}
          </div>
        </div>
      </button>
    {/each}
  </div>
</section>