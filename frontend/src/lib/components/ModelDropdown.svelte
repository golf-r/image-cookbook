<script lang="ts">
  import { MODEL_PRESETS, resolveRequestParamsFor, settings } from '../stores/settings.svelte';
  import { Sparkles, ChevronRight } from 'lucide-svelte';
  import { t } from '../i18n/strings.svelte';

  type Size = 'compact' | 'default';
  type Variant = 'toolbar' | 'standalone';

  type Props = {
    value: string;
    onChange: (v: string) => void;
    size?: Size;
    disabled?: boolean;
    /** Use context: 'toolbar' (single-prompt toolbar) | 'standalone' (default, extensible). */
    variant?: Variant;
    /** [Optional] "Open settings" click callback. When omitted, the entry is not rendered. */
    onOpenSettings?: () => void;
  };

  let {
    value,
    onChange,
    size = 'default',
    disabled = false,
    variant = 'standalone',
    onOpenSettings,
  }: Props = $props();

  let open = $state(false);
  let triggerEl: HTMLButtonElement | null = $state(null);
  let listboxEl: HTMLDivElement | null = $state(null);
  let customMode = $state(false);
  let customInputEl: HTMLInputElement | null = $state(null);

  const preset = $derived(MODEL_PRESETS.find((p) => p.value === value));
  const isKnown = $derived(!!preset);

  // "Missing key" hint dot — the active preset has no API key configured
  // for the credentials that will actually hit the wire. Used by the
  // toolbar variant only; the standalone dialog surfaces its own status
  // chips per row.
  const missingKey = $derived(
    variant === 'toolbar' && resolveRequestParamsFor(value, settings).apiKey.trim() === '',
  );

  // Custom-id mode is only entered when the user opens the popover on a
  // value that doesn't match any preset — e.g. they typed something else
  // in the underlying settings.model field elsewhere.
  $effect(() => {
    if (!open) return;
    customMode = !isKnown && value !== '';
  });

  function selectPreset(v: string) {
    onChange(v);
    open = false;
    triggerEl?.focus();
  }

  function commitCustom() {
    const v = customInputEl?.value.trim();
    if (v) {
      onChange(v);
    }
    open = false;
    triggerEl?.focus();
  }

  function openSettings() {
    open = false;
    onOpenSettings?.();
  }

  function onTriggerKeydown(e: KeyboardEvent) {
    if (disabled) return;
    if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      open = true;
      return;
    }
    if (e.key === 'Escape') {
      open = false;
      return;
    }
    // Type-ahead: typing a single character that matches the first letter
    // of a preset commits that preset without opening the popover. This
    // matches the behaviour of native <select> elements and lets keyboard
    // users hop between models without ever leaving the trigger.
    //
    // Disabled in `toolbar` variant: the trigger sits next to the prompt
    // textarea and would steal type-ahead semantics from the user's
    // actual text input.
    if (variant === 'toolbar') return;
    if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const ch = e.key.toLowerCase();
      const hit = MODEL_PRESETS.find((p) => p.label.toLowerCase().startsWith(ch));
      if (hit) {
        e.preventDefault();
        onChange(hit.value);
      }
    }
  }

  function onListboxKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      open = false;
      triggerEl?.focus();
    }
  }

  function onDocClick(e: MouseEvent) {
    if (!open) return;
    const t = e.target as Node | null;
    if (triggerEl?.contains(t)) return;
    if (listboxEl?.contains(t)) return;
    open = false;
  }
</script>

<svelte:document onclick={onDocClick} />

<div class="relative inline-block">
  <button
    bind:this={triggerEl}
    type="button"
    role="combobox"
    aria-label="模型"
    aria-haspopup="listbox"
    aria-expanded={open}
    aria-controls="model-dropdown-listbox"
    {disabled}
    onclick={() => !disabled && (open = !open)}
    onkeydown={onTriggerKeydown}
    class="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950
           {size === 'compact' ? 'px-2 py-1 text-xs' : 'px-2.5 py-1.5 text-xs'}
           font-medium text-zinc-900 dark:text-zinc-100
           hover:border-zinc-300 dark:hover:border-zinc-700
           focus:outline-none focus:ring-2 focus:ring-[var(--ring)] focus:border-zinc-900 dark:focus:border-zinc-100
           disabled:cursor-not-allowed disabled:opacity-55 transition-colors duration-150"
  >
    {#if preset}
      {@const Icon = preset.icon}
      <Icon size={size === 'compact' ? 11 : 13} strokeWidth={1.75} />
      <span>{preset.label}</span>
    {:else}
      <Sparkles size={size === 'compact' ? 11 : 13} strokeWidth={1.75} />
      <span class="truncate max-w-[10rem]">{value || '选择模型'}</span>
      <span class="inline-flex items-center px-1 py-px rounded text-[9.5px] font-medium bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">自定义</span>
    {/if}
    {#if missingKey}
      <span
        aria-hidden="true"
        title={t('singlePrompt.modelPicker.missingKeyHint')}
        class="inline-block size-1.5 rounded-full bg-amber-500"
      ></span>
    {/if}
    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="opacity-50">
      <polyline points="6 9 12 15 18 9"></polyline>
    </svg>
  </button>

  {#if open}
    <div
      bind:this={listboxEl}
      id="model-dropdown-listbox"
      role="listbox"
      aria-label="模型选项"
      tabindex="-1"
      onkeydown={onListboxKeydown}
      class="absolute left-0 top-full mt-1 z-20 min-w-[14rem] rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-lg overflow-hidden"
    >
      {#each MODEL_PRESETS as p (p.value)}
        {@const Icon = p.icon}
        <button
          type="button"
          role="option"
          aria-selected={p.value === value ? 'true' : 'false'}
          onclick={() => selectPreset(p.value)}
          class="w-full flex items-center gap-2 px-3 py-2 text-left text-sm hover:bg-zinc-50 dark:hover:bg-zinc-900 transition-colors duration-150
                 {p.value === value ? 'bg-zinc-100 dark:bg-zinc-900' : ''}"
        >
          <Icon size={13} strokeWidth={1.75} />
          <span class="flex-1">{p.label}</span>
          <span class="text-2xs text-zinc-400 dark:text-zinc-600">{p.provider === 'MiniMax' ? 'MiniMax' : 'openai-compatible'}</span>
        </button>
      {/each}
      <button
        type="button"
        role="option"
        aria-selected="false"
        onclick={() => (customMode = true)}
        class="w-full flex items-center gap-2 px-3 py-2 text-left text-xs border-t border-zinc-100 dark:border-zinc-900 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-900 transition-colors duration-150"
      >
        <Sparkles size={13} strokeWidth={1.75} />
        <span class="flex-1">输入自定义模型 ID…</span>
      </button>
      {#if customMode}
        <div class="flex items-center gap-1.5 px-3 py-2 border-t border-zinc-100 dark:border-zinc-900 bg-zinc-50/60 dark:bg-zinc-900/30">
          <input
            bind:this={customInputEl}
            type="text"
            placeholder="模型 ID"
            onkeydown={(e) => { if (e.key === 'Enter') commitCustom(); }}
            class="flex-1 rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-[var(--ring)] focus:border-zinc-900 dark:focus:border-zinc-100"
          />
          <button
            type="button"
            onclick={commitCustom}
            class="px-2 py-1 rounded text-xs font-medium bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:bg-zinc-800 dark:hover:bg-zinc-200 transition-colors"
          >
            使用
          </button>
        </div>
      {/if}
      {#if onOpenSettings}
        <button
          type="button"
          onclick={openSettings}
          class="w-full flex items-center justify-between gap-2 px-3 py-1.5 text-left text-2xs text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 border-t border-zinc-100 dark:border-zinc-900 transition-colors duration-150"
        >
          <span>{t('singlePrompt.modelPicker.openSettings')}</span>
          <ChevronRight size={11} strokeWidth={1.75} aria-hidden="true" />
        </button>
      {/if}
    </div>
  {/if}
</div>
