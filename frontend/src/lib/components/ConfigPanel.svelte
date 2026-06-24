<script lang="ts">
  import { settings } from '../stores/settings.svelte';
  import ProviderSummaryCard from './ProviderSummaryCard.svelte';
  import OutputDirPicker from './OutputDirPicker.svelte';

  interface Props {
    mode?: 'single' | 'batch';
    onNeedApiKey?: (provider: 'MiniMax' | 'openai-compatible') => void;
  }

  let { mode = 'batch', onNeedApiKey }: Props = $props();
</script>

<section class="space-y-3">
  <h2 class="text-sm font-semibold text-zinc-900 dark:text-zinc-100">配置</h2>

  <div class="space-y-3">
    <!--
      Model is no longer picked here — ProviderSummaryCard below owns
      model selection (and shows the per-provider key status / 前往设置
      CTA in the same view). Repeating both would force the user to read
      the same model in two places.

      尺寸 (size) is owned by the chip row inside SinglePromptPanel /
      PromptPanel, NOT here — a duplicate select made it ambiguous which
      one was live. The single source of truth is `settings.size` (which
      both the chips and the chips' underlying field write to), and the
      user only ever sees one control.

      并发 (workers) is hidden in single mode: a single-image request has
      no concurrency to tune, so showing a number input there was just
      noise.
    -->
    {#if mode === 'batch'}
      <label class="block">
        <span class="text-xs text-zinc-500 dark:text-zinc-400 mb-1 block">并发</span>
        <input type="number" min="1" max="10" bind:value={settings.workers}
               class="w-full rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-2.5 py-1.5 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[var(--ring)] focus:border-zinc-900 dark:focus:border-zinc-100 transition-colors duration-150" />
      </label>
    {/if}

    <OutputDirPicker />

    <ProviderSummaryCard {onNeedApiKey} />
  </div>
</section>