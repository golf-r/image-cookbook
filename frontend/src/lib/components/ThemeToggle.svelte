<script lang="ts">
  import { settings } from '../stores/settings.svelte';
  import { Sun, Moon, Monitor } from 'lucide-svelte';

  const themes = ['auto', 'light', 'dark'] as const;
  type Theme = (typeof themes)[number];

  function applyTheme(t: 'auto' | 'light' | 'dark', mqMatches: boolean) {
    const dark = t === 'dark' || (t === 'auto' && mqMatches);
    document.documentElement.classList.toggle('dark', dark);
  }

  function onKeydown(e: KeyboardEvent) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const cur = themes.indexOf(settings.theme as Theme);
    const idx = cur < 0 ? 0 : cur;
    const next = e.key === 'ArrowRight'
      ? (idx + 1) % themes.length
      : (idx - 1 + themes.length) % themes.length;
    settings.theme = themes[next];
    // Move focus to the newly active button so screen readers announce it.
    const target = e.currentTarget as HTMLElement;
    const buttons = target.querySelectorAll<HTMLButtonElement>('button');
    buttons[next]?.focus();
  }

  $effect(() => {
    const t = settings.theme;
    localStorage.setItem('imgtest:theme', t);
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    applyTheme(t, mq.matches);

    // Only subscribe to OS theme changes while in 'auto' mode. When the
    // user picks an explicit 'light'/'dark', $effect re-runs and the
    // previous cleanup tears down this listener automatically.
    if (t !== 'auto') return;
    const onChange = (e: MediaQueryListEvent) => applyTheme('auto', e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  });
</script>

<!-- role="group" itself is non-interactive; we intentionally listen on the
     wrapper to provide ←/→ navigation between the three theme buttons. The
     buttons themselves remain the focusable, click-activatable controls. -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
  role="group"
  aria-label="主题"
  onkeydown={onKeydown}
  class="inline-flex items-center gap-0.5 p-0.5 rounded-md bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800"
>
  {#each [['auto', Monitor], ['light', Sun], ['dark', Moon]] as const as entry}
    {@const val = entry[0]}
    {@const Icon = entry[1]}
    <button class="px-2 py-1 rounded transition-colors duration-150
                   {settings.theme === val
                     ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-[0_1px_0_rgba(0,0,0,0.04)]'
                     : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'}"
            onclick={() => (settings.theme = val)}
            aria-label={'theme-' + val}
            aria-pressed={settings.theme === val}>
      <Icon size="13" strokeWidth={1.75} />
    </button>
  {/each}
</div>
