<script lang="ts">
  import { onMount } from 'svelte';
  import { ChevronLeft } from 'lucide-svelte';
  import HeaderBar from './lib/components/HeaderBar.svelte';
  import Sidebar from './lib/components/Sidebar.svelte';
  import StatusBar from './lib/components/StatusBar.svelte';
  import PromptPanel from './lib/components/PromptPanel.svelte';
  import ConfigPanel from './lib/components/ConfigPanel.svelte';
  import GenerateButton from './lib/components/GenerateButton.svelte';
  import SinglePromptPanel from './lib/components/SinglePromptPanel.svelte';
  import TemplateShowcase from './lib/components/TemplateShowcase.svelte';
  import Gallery from './lib/components/Gallery.svelte';
  import SettingsDialog from './lib/components/SettingsDialog.svelte';
  import BatchProgressCard from './lib/components/BatchProgressCard.svelte';
  import Hero, { type HeroChip, type HeroMode } from './lib/components/Hero.svelte';
  import { currentTask, applyProgress, applyLog, applyDone, applyError, applySnapshot } from './lib/stores/task.svelte';
  import { openTaskSocket, type WsMessage } from './lib/api/ws';
  import { refreshGallery } from './lib/api/gallery';
  import { settings } from './lib/stores/settings.svelte';

  type TabId = 'create' | 'gallery';
  type ModeId = 'single' | 'batch';
  type TaskSource = 'single' | 'batch';

  let active = $state<TabId>('create');
  let mode = $state<ModeId>('single');
  let settingsOpen = $state(false);
  let prompt = $state('');
  let activeTaskSource = $state<TaskSource | null>(null);
  let currentTaskId = $state<string | null>(null);
  let closeSocket: (() => void) | null = null;

  function pickTemplate(t: { prompt: string; title: string }) {
    prompt = t.prompt;
    // Switch to single mode and scroll into view
    mode = 'single';
    try {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {}
  }

  // Hero chips are managed by the Hero component now (it ships sensible
  // defaults and re-emits `onchip` / `onmodechange` events). App only owns
  // the side effects (typing the prompt, switching mode, scrolling to top).
  function applyChip(c: { key: HeroChip['key']; sample: string }) {
    prompt = c.sample;
    mode = 'single';
    try {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {}
  }

  function onModeChange(detail: { mode: HeroMode }) {
    mode = detail.mode;
  }

  function cancelActiveTask() {
    // No backend cancel endpoint yet — close the socket so the UI stops
    // listening and the user can retry. The task itself runs to completion
    // on the server; we only stop streaming progress.
    closeSocket?.();
    closeSocket = null;
    if (activeTaskSource === 'batch') active = 'gallery';
  }

  // Switch back to the create tab. Used by the Gallery empty-state CTA.
  function switchToCreateTab() {
    active = 'create';
    try {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {}
  }

  // Open SettingsDialog. Field-focus is not supported by the dialog yet
  // (P2 backlog item), so we just toggle it open — callers can document
  // which field the user should navigate to if needed.
  function openSettingsDialog(_field?: string) {
    settingsOpen = true;
  }

  onMount(() => {
    refreshGallery(settings.outputDir);
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      if (e.key === '1') active = 'create';
      else if (e.key === '2') active = 'gallery';
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  function onStarted(taskId: string, source: TaskSource = 'batch') {
    activeTaskSource = source;
    currentTaskId = taskId;
    closeSocket?.();
    closeSocket = openTaskSocket(taskId, {
      onMessage: (m: WsMessage) => {
        if (m.type === 'snapshot') applySnapshot(m);
        else if (m.type === 'progress') applyProgress(m);
        else if (m.type === 'log') applyLog(m.line);
        else if (m.type === 'done') {
          applyDone(m);
          if (activeTaskSource === 'batch') active = 'gallery';
          refreshGallery(settings.outputDir);
        }
        else if (m.type === 'error') applyError(m.message);
      },
    });
  }

  const titles: Partial<Record<TabId, { title: string; sub: string }>> = {
    gallery: { title: '画廊',  sub: '输出目录中的全部图片，点击查看详情' },
  };
</script>

<div class="min-h-screen flex flex-col bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100">
  <HeaderBar onOpenSettings={() => (settingsOpen = true)} />

  <div class="flex-1 flex">
    <Sidebar {active} onChange={(v) => (active = v)} />

    <main class="flex-1 min-w-0 overflow-y-auto">
      <div class="max-w-[1280px] mx-auto px-5 md:px-10 py-7 md:py-9 pb-28 md:pb-9">
        {#if active === 'create'}
          <Hero
            {mode}
            onchip={applyChip}
            onmodechange={onModeChange}
          />

          <!-- Main content: full-width prompt card in single mode; two-column in batch mode -->
          {#if mode === 'single'}
            <div class="mb-6">
              <SinglePromptPanel
                bind:prompt
                size={settings.size}
                onStarted={(taskId) => onStarted(taskId, 'single')}
                onSubmitted={() => { /* keep prompt: App deliberately retains it for retry */ }}
                onNeedKey={() => (settingsOpen = true)}
                onOpenSettings={() => (settingsOpen = true)}
              />
            </div>

            <div class="mb-6">
              <TemplateShowcase onPick={pickTemplate} />
            </div>
          {:else}
            <div class="grid grid-cols-1 xl:grid-cols-[420px_1fr] gap-6 xl:gap-8">
              <aside class="space-y-5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-5 divide-y divide-zinc-100 dark:divide-zinc-900 [&>*+*]:pt-5">
                <PromptPanel />
                <!-- The current-batch tracker sits between the input and the
                     config so a long-running batch is visible the moment the
                     user scrolls past the prompt section. Self-hides when no
                     task is active. -->
                <BatchProgressCard taskId={activeTaskSource === 'batch' ? currentTaskId : null} />
                <ConfigPanel mode="batch" onNeedApiKey={(_provider: 'MiniMax' | 'openai-compatible') => (settingsOpen = true)} />
                <div class="!pt-4">
                  <GenerateButton onStarted={(taskId) => onStarted(taskId, 'batch')} onNeedKey={() => (settingsOpen = true)} />
                </div>
              </aside>
              <div class="min-w-0">
                <Gallery onCreate={switchToCreateTab} onPickOutputDir={() => openSettingsDialog('outputDir')} />
              </div>
            </div>
          {/if}

          <!-- Single-mode gallery (full width, below the prompt card) -->
          {#if mode === 'single'}
            <Gallery hint="点击图片查看大图" onPickOutputDir={() => openSettingsDialog('outputDir')} />
          {/if}
        {:else}
          {#if titles[active]}
            <header class="mb-6">
              <!--
                Back link to the create tab. The Sidebar is mobile-only
                (md:hidden) and the gallery's empty-state "去创作" CTA
                is hidden once images are loaded, so on a populated
                gallery the user has no obvious way back. The link
                mirrors the keyboard shortcut ("1" returns to create)
                and stays visible regardless of gallery state.
              -->
              <button
                type="button"
                onclick={switchToCreateTab}
                class="inline-flex items-center gap-1 text-xs text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors duration-150 mb-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] rounded px-1 -ml-1"
                aria-label="返回创作面板"
              >
                <ChevronLeft size="13" strokeWidth={1.75} aria-hidden="true" />
                创作
              </button>
              <h1 class="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">{titles[active]!.title}</h1>
              <p class="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">{titles[active]!.sub}</p>
            </header>
          {/if}
          <Gallery onCreate={switchToCreateTab} onPickOutputDir={() => openSettingsDialog('outputDir')} />
        {/if}
      </div>
    </main>
  </div>

  <StatusBar
    status={currentTask.status}
    completed={currentTask.completed}
    total={currentTask.total}
    startedAt={currentTask.startedAt}
  />
  <SettingsDialog bind:open={settingsOpen} />
</div>