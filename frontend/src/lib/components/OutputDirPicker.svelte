<!--
  OutputDirPicker — a controlled input + directory picker + optional preset
  chips for `settings.outputDir`.

  Extracted from ConfigPanel so the same controls can appear in
  SinglePromptPanel's bottom-hint popover (single mode) and the
  ConfigPanel's stacked panel (batch mode). The two surfaces render
  different chrome around it but use the same `bind:value={...}` contract.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { FolderOpen } from 'lucide-svelte';
  import { settings } from '../stores/settings.svelte';

  interface Props {
    /** Optional override for the rendered label. Defaults to "输出目录". */
    label?: string;
    /** Optional override for the picker button's aria-label / title. */
    pickerAriaLabel?: string;
  }

  let { label = '输出目录', pickerAriaLabel = '选择目录' }: Props = $props();

  type Preset = { path: string; label: string; exists: boolean };
  let presets = $state<Preset[]>([]);
  let pickerError = $state('');

  onMount(() => {
    const ac = new AbortController();
    (async () => {
      try {
        const r = await fetch('/api/output-presets', { signal: ac.signal });
        const data = await r.json();
        if (!ac.signal.aborted) presets = data.items ?? [];
      } catch (e) {
        if (!ac.signal.aborted) presets = [];
      }
    })();
    return () => ac.abort();
  });

  async function pickDir() {
    pickerError = '';
    const w = window as Window & { showDirectoryPicker?: (opts?: any) => Promise<FileSystemDirectoryHandle> };
    if (typeof w.showDirectoryPicker === 'function') {
      try {
        const handle = await w.showDirectoryPicker({ mode: 'read' });
        const topDir = handle.name.trim();
        if (!topDir) { pickerError = '无法识别所选目录名'; return; }
        if (topDir.includes('..') || /[<>:"/\\|?*\x00]/.test(topDir)) {
          pickerError = `目录名包含非法字符: ${topDir}`;
          return;
        }
        // Use the picked folder name verbatim. Earlier revisions
        // prepended `output_webui/${topDir}`, which silently rewrote the
        // user's pick into a subfolder the picker never showed — the
        // setting then disagreed with what the user just chose, and the
        // resulting output dir didn't match the user's expectation.
        settings.outputDir = topDir;
        return;
      } catch (e: any) {
        if (e?.name === 'AbortError') return;
        pickerError = `选择失败: ${e?.message ?? e}`;
        return;
      }
    }

    try {
      const input = document.createElement('input');
      input.type = 'file';
      // @ts-ignore
      input.webkitdirectory = true;
      input.style.position = 'fixed';
      input.style.left = '-9999px';
      document.body.appendChild(input);

      let timeoutId: ReturnType<typeof setTimeout> | null = null;
      const chosen: FileList | null = await new Promise((resolve) => {
        const done = (val: FileList | null) => {
          if (timeoutId !== null) { clearTimeout(timeoutId); timeoutId = null; }
          resolve(val);
        };
        input.addEventListener('change', () => done(input.files), { once: true });
        input.click();
        timeoutId = setTimeout(() => done(null), 60_000);
      });

      document.body.removeChild(input);
      if (!chosen || chosen.length === 0) return;

      const first = chosen[0] as File & { webkitRelativePath?: string };
      const rel = first.webkitRelativePath ?? first.name;
      const topDir = rel.split('/')[0].trim();
      if (!topDir) {
        pickerError = '无法识别所选目录名';
        return;
      }
      if (topDir.includes('..') || /[<>:"/\\|?*\x00]/.test(topDir)) {
        pickerError = `目录名包含非法字符: ${topDir}`;
        return;
      }
      // Same fix as the showDirectoryPicker branch above — the user's
      // pick is the truth; don't silently rewrite it under output_webui/.
      settings.outputDir = topDir;
    } catch (e: any) {
      pickerError = `选择失败: ${e?.message ?? e}`;
    }
  }
</script>

<div class="space-y-2">
  <span class="text-xs text-zinc-500 dark:text-zinc-400 block">{label}</span>
  <div class="relative">
    <input
      bind:value={settings.outputDir}
      spellcheck="false"
      placeholder="output_webui"
      oninput={() => { if (pickerError) pickerError = ''; }}
      class="w-full rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 pl-2.5 pr-7 py-1.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[var(--ring)] focus:border-zinc-900 dark:focus:border-zinc-100 transition-colors duration-150"
    />
    <button
      type="button"
      onclick={pickDir}
      class="absolute right-1 top-1/2 -translate-y-1/2 w-6 h-6 grid place-items-center rounded text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors duration-150"
      aria-label={pickerAriaLabel}
      title="资源管理器选择"
    >
      <FolderOpen size="12" strokeWidth={1.75} />
    </button>
  </div>

  {#if pickerError}
    <p class="text-xs text-rose-500" role="alert" aria-live="polite">{pickerError}</p>
  {/if}

  {#if presets.length > 0}
    <div class="flex flex-wrap gap-1">
      {#each presets as p (p.path)}
        <button
          type="button"
          onclick={() => (settings.outputDir = p.path)}
          class="text-2xs font-mono px-1.5 py-0.5 rounded border transition-colors duration-150
                 {settings.outputDir === p.path
                   ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 border-zinc-900 dark:border-zinc-100'
                   : 'border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400 hover:border-zinc-300 dark:hover:border-zinc-700 hover:text-zinc-900 dark:hover:text-zinc-100'}"
        >
          {p.path}
        </button>
      {/each}
    </div>
  {/if}
</div>