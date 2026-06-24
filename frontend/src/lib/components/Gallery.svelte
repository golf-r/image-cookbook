<script lang="ts">
  import { gallery } from '../stores/gallery.svelte';
  import { RefreshCw, Sparkles, ArrowRight } from 'lucide-svelte';
  import Lightbox from './Lightbox.svelte';
  import { refreshGallery } from '../api/gallery';
  import { settings } from '../stores/settings.svelte';

  type Density = 'compact' | 'cozy' | 'comfortable';
  type ShowMetadata = 'hover' | 'always' | 'never';

  type Props = {
    hideHeader?: boolean;
    hint?: string;
    /** Visual density preset. 'cozy' default = 120px columns / 8 cols on lg. */
    density?: Density;
    /** Cap the height (in px) of any card. Default 180. */
    maxHeight?: number;
    /** Breakpoint column counts. Default { sm: 4, md: 6, lg: 8, xl: 9 }. */
    columns?: { sm?: number; md?: number; lg?: number; xl?: number };
    /** When to surface the metadata overlay. Default 'hover'. */
    showMetadata?: ShowMetadata;
    /** Empty-state CTA: switch to the create tab. */
    onCreate?: () => void;
    /** Empty-state secondary link: open SettingsDialog (output dir field). */
    onPickOutputDir?: () => void;
  };

  let {
    hideHeader = false,
    hint,
    density = 'cozy',
    maxHeight = 180,
    columns = { sm: 4, md: 6, lg: 8, xl: 9 },
    showMetadata = 'hover',
    onCreate,
    onPickOutputDir,
  }: Props = $props();

  let activeIndex = $state<number | null>(null);
  let reloading = $state(false);

  // Column widths per density preset (in px). Used for the CSS `columns: Wpx auto` rule.
  const densityWidths: Record<Density, { sm: number; md: number; lg: number; xl: number }> = {
    compact:      { sm: 80,  md: 96,  lg: 100, xl: 108 },
    cozy:         { sm: 90,  md: 110, lg: 120, xl: 132 },
    comfortable:  { sm: 130, md: 160, lg: 180, xl: 200 },
  };

  // Base column counts override: density presets shift both widths AND counts.
  const densityCounts: Record<Density, { sm: number; md: number; lg: number; xl: number }> = {
    compact:      { sm: 5, md: 7, lg: 10, xl: 11 },
    cozy:         { sm: 4, md: 6, lg: 8,  xl: 9 },
    comfortable:  { sm: 3, md: 4, lg: 5,  xl: 6 },
  };

  // Pick the right per-breakpoint base depending on density.
  const baseWidths = $derived(densityWidths[density]);
  const baseCounts = $derived(densityCounts[density]);

  // Allow caller overrides to take precedence over the density defaults.
  const sm = $derived(columns.sm ?? baseCounts.sm);
  const md = $derived(columns.md ?? baseCounts.md);
  const lg = $derived(columns.lg ?? baseCounts.lg);
  const xl = $derived(columns.xl ?? baseCounts.xl);

  // Tailwind doesn't fully cover arbitrary column counts, so we set a CSS variable
  // that the inline `style` consumes. The CSS rule below uses it as the column
  // width; we then constrain by max-width via CSS Grid at each breakpoint.
  const cssVars = $derived(`--g-sm:${sm}; --g-md:${md}; --g-lg:${lg}; --g-xl:${xl};`);

  async function reload() {
    reloading = true;
    try { await refreshGallery(settings.outputDir); } finally { reloading = false; }
  }

  function fmtBytes(n?: number) {
    if (!n) return '';
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)}KB`;
    return `${(n / 1024 / 1024).toFixed(1)}MB`;
  }

  function fmtTimeShort(ms?: number) {
    if (!ms) return '';
    const d = new Date(ms);
    const pad = (n: number) => n.toString().padStart(2, '0');
    return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
</script>

<section class="space-y-3">
  {#if !hideHeader}
    <header class="flex items-center justify-between gap-3">
      <div class="flex items-baseline gap-2 min-w-0">
        <h2 class="text-sm font-semibold text-zinc-900 dark:text-zinc-100 shrink-0">画廊</h2>
        <span class="text-2xs text-zinc-500 dark:text-zinc-400 tabular-nums shrink-0">
          {gallery.images.length}
        </span>
      </div>
      <div class="flex items-center gap-3 min-w-0">
        <span
          class="hidden sm:inline text-2xs text-zinc-400 dark:text-zinc-500 truncate max-w-[180px] font-mono"
          title={settings.outputDir}
        >{settings.outputDir}</span>
        <button onclick={reload} disabled={reloading}
                class="w-7 h-7 grid place-items-center rounded text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-900 disabled:opacity-55 transition-colors duration-150 motion-safe:animate-spin-on-active"
                aria-label="刷新">
          <RefreshCw size="13" strokeWidth={1.75} class={reloading ? 'motion-safe:animate-spin' : ''} />
        </button>
      </div>
    </header>
  {:else if hint}
    <p class="text-xs text-zinc-400 dark:text-zinc-600 -mt-1">{hint}</p>
  {/if}

  {#if gallery.summary}
    <p class="text-xs text-zinc-400 dark:text-zinc-600 -mt-2">{gallery.summary}</p>
  {/if}

  {#if gallery.images.length === 0}
    <div class="border border-dashed border-zinc-200 dark:border-zinc-800 rounded-lg py-14 px-6 flex flex-col items-center justify-center text-center">
      <Sparkles size="20" strokeWidth={1.5} class="mb-3 text-zinc-400 dark:text-zinc-600" aria-hidden="true" />
      <h2 class="text-sm font-semibold text-zinc-700 dark:text-zinc-300">还没有图片</h2>
      <p class="text-xs mt-1 text-zinc-500 dark:text-zinc-500 max-w-[280px]">
        完成出图后会自动出现在这里
      </p>
      {#if onCreate}
        <button
          onclick={onCreate}
          class="mt-4 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium hover:bg-zinc-800 dark:hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-zinc-950 transition-colors duration-150"
          aria-label="前往创作面板"
        >
          去创作
          <ArrowRight size="12" strokeWidth={1.75} aria-hidden="true" />
        </button>
      {/if}
      {#if onPickOutputDir && !settings.outputDir}
        <button
          onclick={onPickOutputDir}
          class="mt-2 text-2xs text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 underline-offset-4 hover:underline transition-colors duration-150"
        >未设置输出目录？ 在设置中选择</button>
      {/if}
    </div>
  {:else}
    <!--
      Density-aware masonry grid.
      - Outer wrapper switches between a CSS Grid (capped by column counts per breakpoint)
        and the legacy `columns: Xpx auto` masonry layout based on density.
      - `compact`/`cozy` use the masonry layout (variable-height thumbs).
      - `comfortable` uses Grid for a more even, comfortable feel.
      Spacing is unified to 6px (gap-1.5) per the redesign.
    -->
    <div
      class="gap-1.5 {density === 'comfortable' ? 'grid grid-cols-[repeat(var(--g-sm),minmax(0,1fr))] md:grid-cols-[repeat(var(--g-md),minmax(0,1fr))] lg:grid-cols-[repeat(var(--g-lg),minmax(0,1fr))] xl:grid-cols-[repeat(var(--g-xl),minmax(0,1fr))]' : '[column-fill:_balance]'}"
      style={density === 'comfortable'
        ? cssVars
        : `columns: ${baseWidths.sm}px auto; @media (min-width: 640px) { columns: ${baseWidths.md}px auto; } @media (min-width: 1024px) { columns: ${baseWidths.lg}px auto; } @media (min-width: 1280px) { columns: ${baseWidths.xl}px auto; }`}
    >
      {#each gallery.images as img, i (img.name)}
        <button
          class="group relative {density === 'comfortable' ? '' : 'mb-1.5 block w-full break-inside-avoid'} rounded-lg overflow-hidden bg-zinc-100 dark:bg-zinc-900 ring-1 ring-zinc-200 dark:ring-zinc-800 hover:ring-zinc-400 dark:hover:ring-zinc-600 focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-zinc-950 transition-all duration-200 outline-none"
          onclick={() => (activeIndex = i)}
          aria-label={img.width && img.height ? `${img.name}, ${img.width}×${img.height}` : img.name}
        >
          <img
            src={img.url}
            alt={img.name}
            loading="lazy"
            class="w-full object-cover"
            style="max-height: {maxHeight}px;"
          />

          <!--
            Hover 信息层 (视觉第二轮 commit 4) — 仅在 showMetadata === 'hover'
            下渲染: 全屏 backdrop-blur 暗玻璃 + 底部 prompt 摘要 + 右上角时间戳。
            'always' / 'never' 模式保持原有行为不变。
          -->
          {#if showMetadata === 'hover'}
            <div
              class="absolute inset-0 bg-black/55 backdrop-blur-sm
                     opacity-0 group-hover:opacity-100
                     transition-opacity duration-150 pointer-events-none
                     flex flex-col justify-end"
              aria-hidden="true"
            >
              <!-- 右上角时间戳 -->
              {#if img.mtime}
                <span class="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-md bg-black/55 text-white/90 text-[10px] tabular-nums leading-none font-mono">
                  {fmtTimeShort(img.mtime)}
                </span>
              {/if}
              <!-- 底部 prompt 摘要 -->
              <span class="block px-2 py-1.5 text-2xs text-white/90 leading-snug line-clamp-2 text-left">
                {img.name}
              </span>
            </div>
          {/if}

          <!-- Top filename pill (always visible at low opacity, bright on hover) -->
          {#if showMetadata !== 'hover'}
            <div class="absolute top-1 left-1 right-1 flex justify-start pointer-events-none">
              <span class="px-1.5 py-0.5 rounded-full bg-black/55 text-white/95 text-[10px] font-mono leading-none truncate max-w-full opacity-0 group-hover:opacity-100 transition-opacity duration-150">
                {img.name}
              </span>
            </div>
          {/if}

          <!-- Bottom-right metadata strip: dimmed at rest, full on hover.
               showMetadata controls the visibility of the strip.
               'hover' 模式下隐藏 (信息已上移至 overlay), 'always' / 'never' 保留旧行为。 -->
          {#if showMetadata !== 'hover'}
            <div
              class="absolute bottom-1 right-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-black/55 text-white/90 text-[10px] tabular-nums leading-none
                     {showMetadata === 'always'
                       ? 'opacity-100'
                       : 'opacity-0 group-hover:opacity-100'}
                     transition-opacity duration-150"
            >
              {#if img.width && img.height}
                <span>{img.width}×{img.height}</span>
              {/if}
              {#if img.size_bytes}
                <span class="opacity-60">·</span>
                <span>{fmtBytes(img.size_bytes)}</span>
              {/if}
              {#if img.mtime}
                <span class="opacity-60">·</span>
                <span>{fmtTimeShort(img.mtime)}</span>
              {/if}
            </div>
          {/if}
        </button>
      {/each}
    </div>
  {/if}
</section>

{#if activeIndex !== null}
  <Lightbox items={gallery.images} bind:index={activeIndex} onClose={() => (activeIndex = null)} onRetry={reload} />
{/if}