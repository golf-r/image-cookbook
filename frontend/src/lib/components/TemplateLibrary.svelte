<script lang="ts">
  import { onMount } from 'svelte';
  import { Sparkles, Loader2 } from 'lucide-svelte';
  import { fetchPromptTemplates } from '../api/templates';
  import type { PromptTemplate } from '../../types/api';

  type Props = {
    onPick: (t: PromptTemplate) => void;
    /** When true, show a small dot next to titles that have a `preview` image. */
    showPreviewBadge?: boolean;
  };

  let { onPick, showPreviewBadge = false }: Props = $props();

  let items = $state<PromptTemplate[]>([]);
  let categories = $state<string[]>([]);
  let active = $state<string>('全部');
  let loading = $state(true);
  let error = $state<string | null>(null);

  onMount(async () => {
    try {
      const r = await fetchPromptTemplates();
      items = r.items ?? [];
      categories = ['全部', ...(r.categories ?? [])];
    } catch (e: any) {
      error = e?.message || '加载模板失败';
    } finally {
      loading = false;
    }
  });

  const filtered = $derived(active === '全部' ? items : items.filter((t) => t.category === active));

  // Group by category for the visual layout
  const grouped = $derived.by(() => {
    if (active !== '全部') {
      return [{ category: active, list: filtered }];
    }
    const map = new Map<string, PromptTemplate[]>();
    for (const t of items) {
      if (!map.has(t.category)) map.set(t.category, []);
      map.get(t.category)!.push(t);
    }
    return Array.from(map.entries()).map(([category, list]) => ({ category, list }));
  });
</script>

<section class="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 overflow-hidden">
  <header class="px-5 py-4 flex items-baseline justify-between border-b border-zinc-100 dark:border-zinc-900">
    <div>
      <h2 class="text-sm font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">Prompt 模板库</h2>
      <p class="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">点选一个模板，prompt 会自动填到上方输入框</p>
    </div>
    {#if items.length > 0}
      <span class="text-2xs text-zinc-400 dark:text-zinc-600 font-mono tabular-nums">{items.length} 个</span>
    {/if}
  </header>

  {#if loading}
    <div class="px-5 py-8 flex items-center justify-center gap-2 text-xs text-zinc-500">
      <Loader2 size="14" class="animate-spin" />
      加载模板中…
    </div>
  {:else if error}
    <div class="px-5 py-6 text-xs text-rose-600 dark:text-rose-400">{error}</div>
  {:else if items.length === 0}
    <div class="px-5 py-8 text-xs text-zinc-500 dark:text-zinc-400 text-center">
      还没有任何模板。在 <code class="text-2xs font-mono text-zinc-700 dark:text-zinc-300">artifacts/prompts/templates.json</code> 里加一些吧。
    </div>
  {:else}
    <!-- Category chips -->
    <div class="px-5 pt-4 pb-3 flex flex-wrap gap-1.5 border-b border-zinc-100 dark:border-zinc-900">
      {#each categories as c (c)}
        <button
          type="button"
          onclick={() => (active = c)}
          class="text-xs px-2.5 py-1 rounded-md border transition-colors duration-150
                 {active === c
                   ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 border-zinc-900 dark:border-zinc-100'
                   : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:border-zinc-300 dark:hover:border-zinc-700 hover:text-zinc-900 dark:hover:text-zinc-100'}"
        >
          {c}
        </button>
      {/each}
    </div>

    <!-- Grouped grid -->
    <div class="px-5 py-4 space-y-5 max-h-[420px] overflow-y-auto">
      {#each grouped as g (g.category)}
        <div>
          <h3 class="text-xs font-medium uppercase tracking-wider text-zinc-400 dark:text-zinc-600 mb-2">
            {g.category}
          </h3>
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {#each g.list as t (t.id)}
              <button
                type="button"
                onclick={() => onPick(t)}
                class="group text-left p-3 rounded-md border border-zinc-200 dark:border-zinc-800 hover:border-zinc-900 dark:hover:border-zinc-100 hover:bg-zinc-50 dark:hover:bg-zinc-900/40 transition-colors duration-150"
              >
                <div class="flex items-start justify-between gap-2 mb-1">
                  <span class="inline-flex items-center gap-1.5 min-w-0">
                    <span class="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">{t.title}</span>
                    {#if showPreviewBadge && t.preview}
                      <span
                        class="inline-block w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0"
                        title="有配图"
                        aria-label="有配图"
                      ></span>
                    {/if}
                  </span>
                  <Sparkles size="12" strokeWidth={1.75} class="text-zinc-300 dark:text-zinc-700 group-hover:text-zinc-900 dark:group-hover:text-zinc-100 transition-colors shrink-0 mt-0.5" />
                </div>
                {#if t.description}
                  <p class="text-xs text-zinc-500 dark:text-zinc-400 line-clamp-1">{t.description}</p>
                {/if}
                <p class="mt-2 text-2xs text-zinc-400 dark:text-zinc-600 line-clamp-2 font-mono leading-relaxed">
                  {t.prompt}
                </p>
              </button>
            {/each}
          </div>
        </div>
      {/each}
    </div>
  {/if}
</section>