<script lang="ts">
  import { prompts, setPrompts, clearPrompts } from '../stores/prompts.svelte';
  import { Upload, FileJson, X, AlertCircle, CheckCircle2, Loader2, Sparkles } from 'lucide-svelte';

  // Inline sample so first-time users can try the batch flow without
  // having to author a prompts.json from scratch. Three items keep the
  // sample visibly "batched" without overloading the preview list.
  // Kept inline (no fetch) so the button works offline + on first load.
  const SAMPLE_JSON = JSON.stringify({
    items: [
      { id: '001', filename: 'portrait.png', prompt: 'a soft-focus portrait, golden hour backlight, 85mm lens, shallow depth of field' },
      { id: '002', filename: 'scene.png',    prompt: 'a rainy city street at night, neon reflections on wet asphalt, cinematic lighting' },
      { id: '003', filename: 'product.png',  prompt: 'a luxury skincare bottle on white marble, soft studio lighting, minimal' },
    ],
  }, null, 2);

  let parsing = $state(false);
  let dragOver = $state(false);
  let inputEl: HTMLInputElement | undefined = $state();

  async function parseText(text: string, fileName: string) {
    parsing = true;
    setPrompts({ error: '' });
    try {
      const r = await fetch('/api/prompts/parse', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ text }),
      });
      if (!r.ok) {
        const detail = await r.json().catch(() => ({}));
        setPrompts({ error: detail.detail ?? `HTTP ${r.status}`, fileName, text: '', total: 0, sample: [] });
        return;
      }
      const data = await r.json();
      setPrompts({
        fileName,
        text,
        total: data.total ?? 0,
        sample: data.sample ?? [],
        error: '',
      });
    } catch (e: any) {
      setPrompts({ error: `请求失败: ${e?.message ?? e}`, fileName, text: '', total: 0, sample: [] });
    } finally {
      parsing = false;
    }
  }

  // One-click sample loader. Re-uses the same parseText + setPrompts path
  // as a real upload so validation, error handling and downstream state
  // (total / sample preview) all behave identically.
  async function loadSample() {
    if (parsing) return;
    await parseText(SAMPLE_JSON, 'prompts.sample.json');
  }

  async function handleFile(file: File | undefined | null) {
    if (!file) return;
    // Strict extension check: must end in exactly ".json" (case-insensitive).
    // Using endsWith('.json') would also accept "evil.json.txt" since the
    // string ends with ".json" via the final "json" — wait, no it wouldn't.
    // But it WOULD accept "evil.JSON" (different case) on case-sensitive
    // systems, and crucially it would accept "eviljson" + "fake.json.png"
    // patterns. Use a regex anchored to the end of the name.
    if (!/\.json$/i.test(file.name)) {
      setPrompts({ error: '请上传 .json 文件', fileName: file.name, text: '', total: 0, sample: [] });
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setPrompts({ error: '文件过大（>8MB）', fileName: file.name, text: '', total: 0, sample: [] });
      return;
    }
    const text = await file.text();
    await parseText(text, file.name);
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    dragOver = false;
    const f = e.dataTransfer?.files?.[0];
    void handleFile(f);
  }

  function fmtSize(n: number) {
    if (n < 1024) return `${n}B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)}KB`;
    return `${(n / 1024 / 1024).toFixed(1)}MB`;
  }
</script>

<section class="space-y-3">
  <div class="flex items-baseline justify-between">
    <h2 class="text-sm font-semibold text-zinc-900 dark:text-zinc-100">提示词文件</h2>
    {#if prompts.total > 0}
      <span class="text-2xs text-zinc-400 dark:text-zinc-600 tabular-nums">{prompts.total} 条</span>
    {/if}
  </div>

  {#if !prompts.fileName || prompts.error}
    <div
      role="button"
      tabindex="0"
      class="relative flex flex-col items-center justify-center gap-1.5 py-6 rounded-lg border border-dashed cursor-pointer transition-colors duration-150
             {dragOver
               ? 'border-zinc-900 dark:border-zinc-100 bg-zinc-50 dark:bg-zinc-900'
               : 'border-zinc-300 dark:border-zinc-700 hover:border-zinc-400 dark:hover:border-zinc-600 hover:bg-zinc-50 dark:hover:bg-zinc-900/40'}"
      onclick={() => inputEl?.click()}
      onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inputEl?.click(); } }}
      ondragover={(e) => { e.preventDefault(); dragOver = true; }}
      ondragleave={() => (dragOver = false)}
      ondrop={onDrop}
    >
      {#if parsing}
        <Loader2 size="18" class="animate-spin text-zinc-400" />
        <span class="text-xs text-zinc-500">解析中…</span>
      {:else}
        <Upload size="16" strokeWidth={1.75} class="text-zinc-400 dark:text-zinc-600" />
        <span class="text-xs text-zinc-700 dark:text-zinc-300">点击或拖拽 JSON 文件到这里</span>
        <span class="text-2xs text-zinc-400 dark:text-zinc-600">prompts.json · 最大 8MB</span>
      {/if}
      <input bind:this={inputEl} type="file" accept=".json,application/json" class="hidden"
             onchange={(e) => handleFile((e.currentTarget as HTMLInputElement).files?.[0])} />
    </div>

    {#if prompts.error}
      <div class="flex items-start gap-1.5 px-2.5 py-1.5 rounded-md text-xs leading-snug bg-rose-50/60 dark:bg-rose-900/15 text-rose-700 dark:text-rose-300 border border-rose-200/60 dark:border-rose-800/40">
        <AlertCircle size="12" class="mt-0.5 shrink-0" />
        <span>{prompts.error}</span>
      </div>
    {/if}

    <!-- One-click sample loader. Saves first-time users from having to
         hand-author a JSON just to see the batch flow. The sample uses
         the same shape /api/prompts/parse accepts, so validation errors
         (if any) surface through the same error path. -->
    <button
      type="button"
      onclick={loadSample}
      disabled={parsing}
      class="inline-flex items-center justify-center gap-1.5 w-full
             px-2.5 py-1.5 rounded-md text-xs font-medium
             border border-zinc-200 dark:border-zinc-800
             bg-white dark:bg-zinc-950
             text-zinc-600 dark:text-zinc-300
             hover:border-zinc-400 dark:hover:border-zinc-600
             hover:text-zinc-900 dark:hover:text-zinc-100
             disabled:opacity-55 disabled:cursor-not-allowed
             transition-colors duration-150"
      aria-label="载入示例 prompts.json"
    >
      <Sparkles size="11" strokeWidth={1.75} />
      没有文件？点此载入示例（3 条 prompts）
    </button>
  {:else}
    <div class="rounded-lg border border-zinc-200 dark:border-zinc-800 overflow-hidden">
      <div class="flex items-center gap-2 px-3 py-2 bg-zinc-50/60 dark:bg-zinc-900/40 border-b border-zinc-200 dark:border-zinc-800">
        <FileJson size="13" strokeWidth={1.75} class="text-emerald-600 dark:text-emerald-400 shrink-0" />
        <span class="text-sm text-zinc-900 dark:text-zinc-100 font-mono truncate flex-1">{prompts.fileName}</span>
        <span class="text-2xs text-zinc-400 dark:text-zinc-600 font-mono tabular-nums shrink-0">{fmtSize(new Blob([prompts.text]).size)}</span>
        <button onclick={clearPrompts} class="w-5 h-5 grid place-items-center rounded text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors duration-150" aria-label="清除">
          <X size="11" strokeWidth={1.75} />
        </button>
      </div>
      <div class="px-3 py-2 flex items-center gap-2 text-xs">
        <CheckCircle2 size="12" class="text-emerald-500 shrink-0" />
        <span class="text-zinc-700 dark:text-zinc-300 tabular-nums">已解析 {prompts.total} 条</span>
        <span class="text-zinc-300 dark:text-zinc-700">·</span>
        <span class="text-zinc-400 dark:text-zinc-600">前 3 条预览</span>
      </div>
      <ul class="divide-y divide-zinc-100 dark:divide-zinc-900">
        {#each prompts.sample as s (s.id)}
          <li class="px-3 py-1.5 text-2xs flex items-baseline gap-2">
            <span class="font-mono text-zinc-400 dark:text-zinc-600 tabular-nums shrink-0 w-8">{s.id}</span>
            <span class="text-zinc-600 dark:text-zinc-400 truncate" title={s.prompt_preview}>{s.prompt_preview}</span>
          </li>
        {/each}
      </ul>
    </div>
  {/if}
</section>
