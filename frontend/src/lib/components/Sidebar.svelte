<script lang="ts">
  import { Sparkles, Images } from 'lucide-svelte';

  type TabId = 'create' | 'gallery';

  let { active, onChange } = $props<{
    active: TabId;
    onChange: (next: TabId) => void;
  }>();

  const items: { id: TabId; label: string; icon: any; kbd: string }[] = [
    { id: 'create',  label: '创作',  icon: Sparkles, kbd: '1' },
    { id: 'gallery', label: '画廊',  icon: Images,   kbd: '2' },
  ];
</script>

<!--
  Mobile-only bottom tab bar. The previous desktop left rail was removed:
  it had only two items (创作 / 画廊) and a "v0.5 / connected" footer that
  duplicated the StatusBar, so it added chrome without adding navigation.
  Desktop users switch tabs via the keyboard (1 / 2) or by clicking the
  gallery preview that's already shown below the prompt card.
-->
<nav class="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-zinc-950/95 backdrop-blur border-t border-zinc-200 dark:border-zinc-800 grid grid-cols-2 pb-[env(safe-area-inset-bottom)]">
  {#each items as it (it.id)}
    {@const Icon = it.icon}
    <button
      class="flex flex-col items-center gap-0.5 py-2.5 transition-colors
             {active === it.id ? 'text-zinc-900 dark:text-zinc-100' : 'text-zinc-400'}"
      onclick={() => onChange(it.id)}
      aria-current={active === it.id ? 'page' : undefined}
    >
      <Icon size="18" strokeWidth={1.75} />
      <span class="text-2xs font-medium">{it.label}</span>
    </button>
  {/each}
</nav>
