<script lang="ts">
  import type { ComponentType } from 'svelte';
  import { Camera, Mountain, ShoppingBag, Palette, Shapes, Sparkles, Layers } from 'lucide-svelte';
  import { t } from '../i18n/strings.svelte';

  export type HeroMode = 'single' | 'batch';

  // Any lucide-style icon component (ComponentType is the project-wide alias).
  export type HeroIcon = ComponentType;

  export interface HeroChip {
    key: 'portrait' | 'scene' | 'product' | 'style' | 'abstract';
    icon: HeroIcon;
    sample: string;
  }

  interface Props {
    mode: HeroMode;
    chips?: HeroChip[];
    onchip?: (detail: { key: HeroChip['key']; sample: string }) => void;
    onmodechange?: (detail: { mode: HeroMode }) => void;
    /** Chip 区左侧的小标题文本（"快速开始" / "Quick start"）。 */
    quickStartLabel?: string;
    /** 顶部 hairline 是否渲染；窄屏始终隐藏。默认 true。 */
    showDivider?: boolean;
  }

  let {
    mode,
    chips: chipsProp,
    onchip,
    onmodechange,
    quickStartLabel,
    showDivider = true,
  }: Props = $props();

  // Default chip set — matches the original App.svelte heroChips.
  const defaultChips: HeroChip[] = [
    { key: 'portrait', icon: Camera,     sample: 'a soft-focus portrait, golden hour backlight, 85mm lens' },
    { key: 'scene',    icon: Mountain,   sample: 'a rainy city street at night, neon reflections on wet asphalt' },
    { key: 'product',  icon: ShoppingBag, sample: 'a luxury skincare bottle on white marble, soft studio lighting' },
    { key: 'style',    icon: Palette,    sample: 'oil painting portrait, classical chiaroscuro, rich warm tones' },
    { key: 'abstract', icon: Shapes,     sample: 'swirling pools of magenta and teal ink in water, 8k' },
  ];

  const chips = $derived<HeroChip[]>(chipsProp && chipsProp.length > 0 ? chipsProp : defaultChips);

  // Resolved quick-start label — falls back to the zh-CN string from the i18n
  // dict so callers don't have to pass it. We still accept a prop override so
  // the App can inject the en-US copy without duplicating the dict lookup.
  const resolvedQuickStartLabel = $derived(
    quickStartLabel ?? t('hero.quickStart'),
  );

  // Mode tabs
  const modes: { id: HeroMode; label: string; hint: string; icon: HeroIcon }[] = [
    { id: 'single', label: '单图', hint: '一段 prompt → 一张图', icon: Sparkles },
    { id: 'batch',  label: '批量', hint: 'prompts.json → 多张图', icon: Layers },
  ];

  function handleChip(c: HeroChip) {
    onchip?.({ key: c.key, sample: c.sample });
  }

  function handleMode(m: HeroMode) {
    if (m !== mode) onmodechange?.({ mode: m });
  }

  // Title style is keyed off the current mode. Editorial-quiet:
  // 34/40px, single weight, tight tracking. No gradient, no shadow.
  // Both modes use the same outer sizing; the batch heading reads shorter
  // because its label string is shorter.
  const titleClass =
    'mt-3 text-[34px] md:text-[40px] font-semibold leading-[1.05] tracking-[-0.025em] text-zinc-900 dark:text-zinc-100';

  // Subhead — the quiet, plain reading copy that lives under the title.
  const subClass =
    'mt-3 text-md leading-[1.55] max-w-[42ch] text-zinc-500 dark:text-zinc-400';
</script>

<header class="relative">
  <!-- Top hairline divider — narrow-screen only fades out so the header
       doesn't feel clipped on phones. Editorial layout cues. -->
  {#if showDivider}
    <div
      aria-hidden="true"
      class="hidden sm:block border-t border-zinc-200/40 dark:border-zinc-800/40 pt-6"
    ></div>
  {/if}

  <div class="relative">
    <!-- Title + sub. Sub gets max-w-[42ch] so lines don't stretch on wide
         screens — keeps the editorial column reading rhythm. -->
    {#if mode === 'single'}
      <h1 class={titleClass}>
        {t('hero.titleA')}<br class="hidden sm:block" />
        <span class="text-zinc-500 dark:text-zinc-400">
          {t('hero.titleB')}
        </span>
      </h1>
      <p class={subClass}>
        {t('hero.sub')}
      </p>
    {:else}
      <h1 class={titleClass}>
        {t('hero.batch.titleA')}
      </h1>
      <p class={subClass}>
        {t('hero.batch.sub')}
      </p>
    {/if}

    <!-- Chip cloud + mode tablist.
         Desktop (md+): single row, label on the left, chips in the middle,
         tablist pinned to the right edge via flex-justify-between.
         Mobile (<md): stacks into two rows — label above the chip strip,
         tablist below it. Hairline under the chip row is implicit from
         the section break. -->
    <div class="mt-7 sm:mt-8">
      <!-- Row 1: quick-start label + chip strip (desktop: label on left,
           chip strip fills; mobile: label above chip strip) -->
      <div class="md:flex md:items-center md:justify-between md:gap-6">
        <!-- Quick-start label is decorative on desktop (the chip names
             carry the meaning), but it's the only heading-like element
             on mobile so it's still aria-hidden — the chip buttons keep
             the accessible name. -->
        <span
          aria-hidden="true"
          class="hidden md:inline-block text-2xs uppercase tracking-[0.12em] text-zinc-400 dark:text-zinc-500 shrink-0"
        >
          {resolvedQuickStartLabel}
        </span>

        <!-- On mobile we render the label above the chip strip so it
             reads like a section header. Hidden on desktop because the
             desktop row already has the label inline. -->
        <span
          aria-hidden="true"
          class="md:hidden block text-2xs uppercase tracking-[0.12em] text-zinc-400 dark:text-zinc-500 mb-2"
        >
          {resolvedQuickStartLabel}
        </span>

        <!-- Decorative chip cloud — interactive quick-start. No float
             animation, no glassy backdrop, no hover gradient. Hairline
             border + plain hover fill. -->
        <div
          data-testid="hero-chip-cloud"
          class="flex md:flex-wrap items-center gap-2 overflow-x-auto md:overflow-visible snap-x snap-mandatory md:snap-none -mx-5 px-5 md:mx-0 md:px-0 min-w-0"
        >
          {#each chips as c (c.key)}
            {@const ChipIcon = c.icon}
            {@const truncated = c.sample.length > 60 ? c.sample.slice(0, 60) + '…' : c.sample}
            <button
              type="button"
              onclick={() => handleChip(c)}
              aria-label={`${t(`hero.chip.${c.key}`)}：${truncated}`}
              class="group inline-flex shrink-0 snap-start items-center gap-1.5
                     pl-2.5 pr-3 py-1.5 rounded-full
                     border border-zinc-200/70 dark:border-zinc-800
                     hover:bg-zinc-50 dark:hover:bg-zinc-900/40
                     text-xs font-medium text-zinc-700 dark:text-zinc-300
                     focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[var(--ring)]
                     transition-colors duration-150"
              title={c.sample}
            >
              <ChipIcon size="12" strokeWidth={2} class="text-zinc-500 dark:text-zinc-400" />
              {t(`hero.chip.${c.key}`)}
            </button>
          {/each}
        </div>
      </div>

      <!-- Row 2 (or shared row on desktop, but pushed to a new line on
           mobile because of the column wrap). Mode tabs. -->
      <div class="mt-3 md:mt-0">
        <div
          role="tablist"
          aria-label="生成模式"
          class="inline-flex items-center gap-0.5 p-0.5 rounded-lg border border-zinc-200/70 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-900/40"
        >
          {#each modes as m (m.id)}
            {@const Icon = m.icon}
            <button
              type="button"
              role="tab"
              aria-selected={mode === m.id}
              onclick={() => handleMode(m.id)}
              class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors duration-200
                     focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]
                     {mode === m.id
                       ? 'bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800'
                       : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 border border-transparent'}"
              title={m.hint}
            >
              <Icon size="13" strokeWidth={1.75} />
              {m.label}
            </button>
          {/each}
        </div>
      </div>
    </div>
  </div>
</header>
