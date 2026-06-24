<script lang="ts">
  import { onMount } from 'svelte';
  import { RotateCw, Copy, ImageOff, ChevronRight, Sparkles, Check, X } from 'lucide-svelte';
  import { fetchPromptTemplates } from '../api/templates';
  import Lightbox from './Lightbox.svelte';
  import type { GalleryItem, PromptTemplate } from '../../types/api';
  import { t } from '../i18n/strings.svelte';

  /**
   * Horizontal "curated prompt" showcase. Each category gets its own row;
   * each row scrolls horizontally and is keyboard-navigable with ←/→.
   *
   * Boundaries (vs. the full design doc — not implemented here):
   *   - No CRUD: this is read-only over the existing `/api/prompt-templates`.
   *   - No detail/edit dialogs.
   *   - No CI-fetched real previews; the JSON ships with placeholder URLs.
   */
  type Props = {
    onPick: (t: PromptTemplate) => void;
    /** Optional reuse callback — e.g. re-run a previous prompt as a reference. */
    onReuse?: (t: PromptTemplate, opts?: { asReference?: boolean }) => void;
  };

  let { onPick, onReuse }: Props = $props();

  let items = $state<PromptTemplate[]>([]);
  let loading = $state(true);
  let error = $state<string | null>(null);

  // Lightbox state for thumb clicks (single-image mode).
  let lightboxOpen = $state(false);
  let lightboxIndex = $state(0);
  let lightboxItems = $state<GalleryItem[]>([]);

  // Per-row scroll containers, keyed by category.
  let rowRefs: Record<string, HTMLDivElement | null> = $state({});

  onMount(async () => {
    try {
      const r = await fetchPromptTemplates();
      items = r.items ?? [];
    } catch (e: any) {
      error = e?.message || t('showcase.loadFail');
    } finally {
      loading = false;
    }
  });

  const grouped = $derived.by(() => {
    const map = new Map<string, PromptTemplate[]>();
    for (const it of items) {
      if (!map.has(it.category)) map.set(it.category, []);
      map.get(it.category)!.push(it);
    }
    return Array.from(map.entries()).map(([category, list]) => ({ category, list }));
  });

  // Per-template copy state: 'idle' | 'success' | 'fail'. After ~1.6s, revert to idle.
  type CopyState = 'idle' | 'success' | 'fail';
  let copyState = $state<Record<string, CopyState>>({});
  let copyTimers: Record<string, ReturnType<typeof setTimeout>> = {};

  async function handleCopy(tpl: PromptTemplate) {
    // Try the async clipboard API first; fall back to a hidden textarea + execCommand.
    let ok = false;
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(tpl.prompt);
        ok = true;
      } else {
        const ta = document.createElement('textarea');
        ta.value = tpl.prompt;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand('copy');
        document.body.removeChild(ta);
      }
    } catch {
      ok = false;
    }

    copyState[tpl.id] = ok ? 'success' : 'fail';
    if (copyTimers[tpl.id]) clearTimeout(copyTimers[tpl.id]);
    copyTimers[tpl.id] = setTimeout(() => {
      copyState[tpl.id] = 'idle';
    }, 1600);
  }

  function openLightboxFor(t: PromptTemplate) {
    if (!t.preview) {
      // No preview: emit onPick so the caller can fire a generation.
      onPick(t);
      return;
    }
    lightboxItems = [{
      url: t.preview.imageUrl,
      name: t.title,
      width: t.preview.width,
      height: t.preview.height,
    }];
    lightboxIndex = 0;
    lightboxOpen = true;
  }

  function scrollRow(category: string, dir: -1 | 1) {
    const el = rowRefs[category];
    if (!el) return;
    el.scrollBy({ left: dir * Math.max(el.clientWidth - 64, 240), behavior: 'smooth' });
  }

  function onRowKey(category: string, e: KeyboardEvent) {
    if (e.key === 'ArrowRight') { e.preventDefault(); scrollRow(category, 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); scrollRow(category, -1); }
  }
</script>

<section class="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 overflow-hidden">
  <header class="px-5 py-4 flex items-baseline justify-between border-b border-zinc-100 dark:border-zinc-900">
    <div>
      <h2 class="text-sm font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
        {t('showcase.title')}
      </h2>
      <p class="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
        {t('showcase.subtitle')}
      </p>
    </div>
    {#if items.length > 0}
      <span class="text-2xs text-zinc-400 dark:text-zinc-600 font-mono tabular-nums">{t('showcase.count', undefined, { n: String(items.length) })}</span>
    {/if}
  </header>

  {#if loading}
    <div class="px-5 py-8 flex items-center justify-center gap-2 text-xs text-zinc-500">
      <Sparkles size="14" class="animate-pulse" />
      {t('showcase.loading')}
    </div>
  {:else if error}
    <div class="px-5 py-6 text-xs text-rose-600 dark:text-rose-400">{error}</div>
  {:else if items.length === 0}
    <div class="px-5 py-8 text-xs text-zinc-500 dark:text-zinc-400 text-center">
      {t('showcase.empty.before')}<code class="text-2xs font-mono text-zinc-700 dark:text-zinc-300">artifacts/prompts/templates.json</code>{t('showcase.empty.after')}
    </div>
  {:else}
    <div class="px-5 py-4 space-y-5 max-h-[560px] overflow-y-auto motion-reduce:scroll-auto [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar]:h-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-zinc-300 dark:[&::-webkit-scrollbar-thumb]:bg-zinc-700 [&::-webkit-scrollbar-track]:bg-transparent">
      {#each grouped as g (g.category)}
        <div>
          <div class="flex items-center justify-between mb-2">
            <div class="flex items-baseline gap-2 min-w-0">
              <h3 class="text-xs font-medium uppercase tracking-wider text-zinc-400 dark:text-zinc-600 truncate"
                  aria-label={t('showcase.categoryAria', undefined, { category: g.category, n: String(g.list.length) })}>
                {g.category}
              </h3>
              <span class="shrink-0 inline-flex items-center px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-900 text-[10px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                {g.list.length}
              </span>
            </div>
            <div class="hidden md:flex items-center gap-1">
              <button
                type="button"
                onclick={() => scrollRow(g.category, -1)}
                aria-label={t('showcase.scrollLeft')}
                class="w-6 h-6 grid place-items-center rounded text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-900"
              >
                <ChevronRight size="12" strokeWidth={2} class="rotate-180" />
              </button>
              <button
                type="button"
                onclick={() => scrollRow(g.category, 1)}
                aria-label={t('showcase.scrollRight')}
                class="w-6 h-6 grid place-items-center rounded text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-900"
              >
                <ChevronRight size="12" strokeWidth={2} />
              </button>
            </div>
          </div>
          <!-- Horizontal scroller. Using role="toolbar" so the linter accepts the
               keydown handler; users navigate with ←/→ which is consistent with
               toolbar arrow-key semantics. -->
<div
            bind:this={rowRefs[g.category]}
            tabindex="0"
            role="toolbar"
            aria-label={t('showcase.rowAria', undefined, { category: g.category })}
            onkeydown={(e) => onRowKey(g.category, e)}
            class="flex gap-3 overflow-x-auto pb-1 -mx-1 px-1 snap-x snap-mandatory scroll-smooth motion-reduce:scroll-auto focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 focus-visible:ring-offset-2 rounded [&::-webkit-scrollbar]:h-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-zinc-300 dark:[&::-webkit-scrollbar-thumb]:bg-zinc-700 [&::-webkit-scrollbar-track]:bg-transparent"
          >
            {#each g.list as tpl (tpl.id)}
              <article class="group snap-start shrink-0 w-[300px] sm:w-[340px] rounded-xl border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600 bg-white dark:bg-zinc-950 transition-colors duration-150 overflow-hidden flex">
                <!-- 16:9 thumb on the left — clicking opens the lightbox preview -->
                <button
                  type="button"
                  onclick={() => openLightboxFor(tpl)}
                  aria-label={tpl.preview ? t('showcase.previewAria', undefined, { title: tpl.title }) : t('showcase.generateAria', undefined, { title: tpl.title })}
                  class="relative shrink-0 w-[160px] sm:w-[220px] aspect-video bg-zinc-100 dark:bg-zinc-900 overflow-hidden grid place-items-center"
                >
                  {#if tpl.preview}
                    <img
                      src={tpl.preview.imageUrl}
                      alt={tpl.preview.alt}
                      loading="lazy"
                      class="w-full h-full object-cover transition-transform duration-200 motion-reduce:transition-none group-hover:scale-[1.03]"
                    />
                  {:else}
                    <span class="absolute inset-1 rounded border border-dashed border-zinc-300 dark:border-zinc-700 grid place-items-center text-center px-2">
                      <span class="flex flex-col items-center gap-1 text-2xs text-zinc-400 dark:text-zinc-600">
                        <ImageOff size="14" strokeWidth={1.5} />
                        <span>{t('showcase.noPreview')}</span>
                        <span class="text-zinc-500 dark:text-zinc-500 underline-offset-2 group-hover:underline">{t('showcase.generateNow')}</span>
                      </span>
                    </span>
                  {/if}
                </button>
                <!-- text body on the right — the whole panel picks the prompt.
                     Using a div with role=button so we can legally nest real <button>s
                     (reuse / copy) inside. Inner buttons stopPropagation so onPick
                     doesn't double-fire. -->
                <div
                  role="button"
                  tabindex="0"
                  aria-label={t('showcase.useAria', undefined, { title: tpl.title })}
                  onclick={() => onPick(tpl)}
                  onkeydown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      // Don't hijack keystrokes typed into a nested focusable child.
                      const t = e.target as HTMLElement;
                      if (t !== e.currentTarget) return;
                      e.preventDefault();
                      onPick(tpl);
                    }
                  }}
                  class="flex-1 min-w-0 p-4 flex flex-col text-left transition-colors hover:bg-zinc-50/60 dark:hover:bg-zinc-900/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 rounded-r-md cursor-pointer"
                >
                  <h4 class="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">{tpl.title}</h4>
                  {#if tpl.description}
                    <p class="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400 line-clamp-1">{tpl.description}</p>
                  {/if}
                  <p class="mt-1.5 text-2xs text-zinc-400 dark:text-zinc-600 font-mono line-clamp-2 leading-relaxed">
                    {tpl.prompt}
                  </p>
                  <!-- hover-revealed action buttons — real <button> so they're keyboard-activatable.
                       stopPropagation prevents the parent <button> (which fires onPick) from also firing. -->
                  <div class="mt-auto pt-2 flex items-center gap-1 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150 motion-reduce:transition-none">
                    <button
                      type="button"
                      onclick={(e) => { e.stopPropagation(); onReuse?.(tpl); }}
                      disabled={!onReuse}
                      aria-label={t('showcase.reuseAria', undefined, { title: tpl.title })}
                      title={t('showcase.reuse')}
                      class="inline-flex items-center gap-1 px-2 py-1 rounded text-xs text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 hover:text-zinc-900 dark:hover:text-zinc-100 disabled:opacity-55 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100"
                    >
                      <RotateCw size="11" strokeWidth={2} />
                      {t('showcase.reuse')}
                    </button>
                    <button
                      type="button"
                      onclick={(e) => { e.stopPropagation(); handleCopy(tpl); }}
                      aria-label={t('showcase.copyAria', undefined, { title: tpl.title })}
                      title={t('showcase.copy')}
                      class="inline-flex items-center gap-1 px-2 py-1 rounded text-xs text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 hover:text-zinc-900 dark:hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 transition-colors duration-150"
                    >
                      {#if copyState[tpl.id] === 'success'}
                        <Check size="11" strokeWidth={2} class="text-emerald-600 dark:text-emerald-400" />
                        <span class="text-emerald-600 dark:text-emerald-400">{t('showcase.copySuccess')}</span>
                      {:else if copyState[tpl.id] === 'fail'}
                        <X size="11" strokeWidth={2} class="text-rose-600 dark:text-rose-400" />
                        <span class="text-rose-600 dark:text-rose-400">{t('showcase.copyFail')}</span>
                      {:else}
                        <Copy size="11" strokeWidth={1.75} />
                        {t('showcase.copy')}
                      {/if}
                    </button>
                  </div>
                </div>
              </article>
            {/each}
          </div>
        </div>
      {/each}
    </div>
  {/if}
</section>

{#if lightboxOpen}
  <Lightbox items={lightboxItems} bind:index={lightboxIndex} onClose={() => (lightboxOpen = false)} />
{/if}