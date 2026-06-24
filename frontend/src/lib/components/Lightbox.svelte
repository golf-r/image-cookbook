<script lang="ts">
  import { X, Download, ChevronLeft, ChevronRight, ZoomIn, ZoomOut, Maximize2, Loader2, ImageOff, RefreshCw } from 'lucide-svelte';
  import { onMount, onDestroy } from 'svelte';
  import type { GalleryItem } from '../../types/api';

  let { items, index = $bindable(), onClose, onRetry } = $props<{
    items: GalleryItem[];
    index: number;
    onClose: () => void;
    /** Optional callback fired alongside the in-place reloadImage on retry,
     *  letting parents (e.g. Gallery) also refresh their backing data. */
    onRetry?: () => void;
  }>();

  const current = $derived(items[index]);
  const hasPrev = $derived(index > 0);
  const hasNext = $derived(index < items.length - 1);

  const MIN_ZOOM = 0.25;
  const MAX_ZOOM = 8;

  let zoom = $state(1);
  let panX = $state(0);
  let panY = $state(0);
  let dragging = $state(false);
  let dragStart = { x: 0, y: 0, panX: 0, panY: 0 };
  // Drives `will-change` on the image: only attached during active interaction
  // (drag, wheel-zoom, button-zoom) and removed shortly after, so the GPU layer
  // is not retained for the entire lifetime of the lightbox.
  let isInteracting = $state(false);

  // Image load state machine (loading -> loaded | failed). `imgSrc` is the
  // actually-mounted URL; `mountedUrl` is a one-shot guard so a stale onload/
  // onerror from a previous src cannot flip the new image into the wrong state.
  let imgLoading = $state(true);
  let imgFailed = $state(false);
  let imgSrc = $state<string | null>(null);
  let mountedUrl = '';

  // Transient zoom-percentage bubble. Shown on any zoom path (wheel / button /
  // keyboard +/- / 0 reset) and fades after 1.2s.
  let zoomBubbleVisible = $state(false);
  let zoomBubbleText = $state('');

  // Container the focus trap operates on; also receives initial focus so that
  // keyboard users land inside the dialog when it opens.
  let dialogEl: HTMLDivElement | null = null;
  let previousActiveElement: HTMLElement | null = null;

  // Tracks every active timer so onDestroy can clear them — leaving stale
  // timers behind would call setState on an unmounted component.
  const timers = new Set<ReturnType<typeof setTimeout>>();

  function setTimer(fn: () => void, ms: number) {
    const id = setTimeout(() => {
      timers.delete(id);
      fn();
    }, ms);
    timers.add(id);
    return id;
  }

  function clearAllTimers() {
    for (const id of timers) clearTimeout(id);
    timers.clear();
  }

  let interactingResetTimer: ReturnType<typeof setTimeout> | null = null;
  function markInteracting() {
    isInteracting = true;
    if (interactingResetTimer !== null) {
      clearTimeout(interactingResetTimer);
      timers.delete(interactingResetTimer);
    }
    interactingResetTimer = setTimer(() => {
      isInteracting = false;
      interactingResetTimer = null;
    }, 250);
  }

  let bubbleTimer: ReturnType<typeof setTimeout> | null = null;
  function showZoomBubble() {
    zoomBubbleText = `${Math.round(zoom * 100)}%`;
    zoomBubbleVisible = true;
    if (bubbleTimer !== null) {
      clearTimeout(bubbleTimer);
      timers.delete(bubbleTimer);
    }
    bubbleTimer = setTimer(() => {
      zoomBubbleVisible = false;
      bubbleTimer = null;
    }, 1200);
  }

  function onImgLoad() {
    // Guard: if a faster src swap happened while this image was still in
    // flight, the new image is now mounted and this onload is stale.
    if (mountedUrl !== imgSrc) return;
    imgLoading = false;
    imgFailed = false;
  }

  function onImgError() {
    if (mountedUrl !== imgSrc) return;
    imgLoading = false;
    imgFailed = true;
  }

  function reloadImage() {
    if (!current) return;
    // Cache-bust via a query string so the browser re-fetches instead of
    // returning the cached 4xx/5xx response.
    const url = `${current.url}?t=${Date.now()}`;
    imgLoading = true;
    imgFailed = false;
    imgSrc = url;
    mountedUrl = url;
  }

  function reset() {
    zoom = 1;
    panX = 0;
    panY = 0;
    showZoomBubble();
  }

  function clampZoom(z: number) {
    return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z));
  }

  function zoomBy(factor: number, originX?: number, originY?: number) {
    const next = clampZoom(zoom * factor);
    if (next === zoom) return;
    // Zoom toward the cursor: keep the point under cursor stationary
    if (originX !== undefined && originY !== undefined) {
      const ratio = next / zoom;
      panX = originX - (originX - panX) * ratio;
      panY = originY - (originY - panY) * ratio;
    }
    zoom = next;
    markInteracting();
    showZoomBubble();
  }

  function prev() {
    if (hasPrev) { index = index - 1; reset(); }
  }
  function next() {
    if (hasNext) { index = index + 1; reset(); }
  }

  function getFocusable(): HTMLElement[] {
    if (!dialogEl) return [];
    const sel = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    return Array.from(dialogEl.querySelectorAll<HTMLElement>(sel))
      .filter((el) => el.offsetParent !== null || el === document.activeElement);
  }

  function trapFocus(e: KeyboardEvent) {
    const focusables = getFocusable();
    if (focusables.length === 0) {
      e.preventDefault();
      dialogEl?.focus();
      return;
    }
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const activeEl = document.activeElement as HTMLElement | null;
    const insideDialog = !!dialogEl && !!activeEl && dialogEl.contains(activeEl);
    if (e.shiftKey) {
      if (!insideDialog || activeEl === first) {
        e.preventDefault();
        last.focus();
      }
    } else {
      if (!insideDialog || activeEl === last) {
        e.preventDefault();
        first.focus();
      }
    }
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === 'Tab') {
      // Focus trap — keep tab cycling inside the dialog and stop App-level
      // shortcuts from acting on the same keystroke.
      e.stopPropagation();
      trapFocus(e);
      return;
    }
    if (e.key === 'Escape') {
      e.stopPropagation();
      onClose();
    } else if (e.key === 'ArrowLeft') {
      e.stopPropagation();
      prev();
    } else if (e.key === 'ArrowRight') {
      e.stopPropagation();
      next();
    } else if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      e.stopPropagation();
      zoomBy(1.25);
    } else if (e.key === '-' || e.key === '_') {
      e.preventDefault();
      e.stopPropagation();
      zoomBy(1 / 1.25);
    } else if (e.key === '0') {
      e.preventDefault();
      e.stopPropagation();
      reset();
    }
  }

  function onWheel(e: WheelEvent) {
    e.preventDefault();
    // Origin is relative to the image stage container (which is centered).
    // We use viewport coords offset from container center for the math.
    const stage = e.currentTarget as HTMLElement;
    const rect = stage.getBoundingClientRect();
    const ox = e.clientX - rect.left - rect.width / 2;
    const oy = e.clientY - rect.top - rect.height / 2;
    const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
    zoomBy(factor, ox, oy);
  }

  function onMouseDown(e: MouseEvent) {
    if (e.button !== 0) return;
    dragging = true;
    isInteracting = true;
    dragStart = { x: e.clientX, y: e.clientY, panX, panY };
    (e.currentTarget as HTMLElement).style.cursor = 'grabbing';
  }

  function onMouseMove(e: MouseEvent) {
    if (!dragging) return;
    panX = dragStart.panX + (e.clientX - dragStart.x);
    panY = dragStart.panY + (e.clientY - dragStart.y);
  }

  function onMouseUp(e: MouseEvent) {
    if (!dragging) return;
    dragging = false;
    (e.currentTarget as HTMLElement).style.cursor = '';
    // Keep will-change on briefly so the final transform settles, then drop it.
    markInteracting();
  }

  function onDoubleClick(e: MouseEvent) {
    if (zoom === 1) {
      const stage = e.currentTarget as HTMLElement;
      const rect = stage.getBoundingClientRect();
      const ox = e.clientX - rect.left - rect.width / 2;
      const oy = e.clientY - rect.top - rect.height / 2;
      zoomBy(2, ox, oy);
    } else {
      reset();
    }
  }

  // Reset zoom when switching images via the index prop changing externally
  let lastIndex = index;
  $effect(() => {
    if (index !== lastIndex) {
      lastIndex = index;
      reset();
    }
  });

  // Drive the image load state machine: any time `current.url` changes (new
  // image, reload, prev/next) we re-arm loading and bump `mountedUrl` so the
  // pending onload/onerror callbacks are bound to this exact src.
  $effect(() => {
    const url = current?.url;
    if (!url) return;
    imgLoading = true;
    imgFailed = false;
    imgSrc = url;
    mountedUrl = url;
  });

  onMount(() => {
    document.body.style.overflow = 'hidden';
    previousActiveElement = document.activeElement as HTMLElement | null;
    // Defer initial focus so the dialog DOM is mounted; setTimer guarantees the
    // timeout is cleared on unmount.
    setTimer(() => {
      const focusables = getFocusable();
      if (focusables.length > 0) focusables[0].focus();
      else dialogEl?.focus();
    }, 0);
  });

  onDestroy(() => {
    document.body.style.overflow = '';
    clearAllTimers();
    interactingResetTimer = null;
    // Restore focus to the element that opened the lightbox
    if (previousActiveElement && typeof previousActiveElement.focus === 'function') {
      try { previousActiveElement.focus(); } catch {}
    }
  });

  function download() {
    if (!current) return;
    const a = document.createElement('a');
    a.href = current.url;
    a.download = current.name;
    a.click();
  }

  function fmtBytes(n?: number) {
    if (!n) return '';
    if (n < 1024) return `${n}B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)}KB`;
    return `${(n / 1024 / 1024).toFixed(1)}MB`;
  }

  function fmtTime(ms?: number) {
    if (!ms) return '';
    const d = new Date(ms);
    const pad = (n: number) => n.toString().padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }
</script>

<svelte:window onkeydown={onKey} />

<div
  bind:this={dialogEl}
  class="fixed inset-0 z-50 bg-zinc-950/95 backdrop-blur-sm flex flex-col outline-none"
  role="dialog" aria-modal="true"
  tabindex="-1"
>
  <!-- Top bar: filename + meta + zoom + close -->
  <div class="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-zinc-800/60">
    <div class="flex items-baseline gap-3 min-w-0 flex-1">
      <span class="text-sm text-zinc-100 font-mono truncate" title={current?.name}>{current?.name ?? ''}</span>
      <span class="text-2xs text-zinc-500 tabular-nums shrink-0 hidden sm:inline">{index + 1} / {items.length}</span>
    </div>
    <div class="flex items-center gap-3 text-2xs text-zinc-400 tabular-nums shrink-0">
      {#if current?.width && current?.height}
        <span>{current.width}×{current.height}</span>
      {/if}
      {#if current?.size_bytes}
        <span class="text-zinc-600">·</span>
        <span>{fmtBytes(current.size_bytes)}</span>
      {/if}
      {#if current?.mtime}
        <span class="text-zinc-600 hidden md:inline">·</span>
        <span class="hidden md:inline">{fmtTime(current.mtime)}</span>
      {/if}
    </div>
    <div class="flex items-center gap-0.5 shrink-0">
      <!-- Zoom controls -->
      <div class="flex items-center gap-0.5 mr-1 px-1 py-0.5 rounded bg-zinc-900/60 border border-zinc-800/60">
        <button
          onclick={() => zoomBy(1 / 1.25)}
          class="w-6 h-6 grid place-items-center rounded text-zinc-300 hover:bg-zinc-800 hover:text-zinc-100 disabled:opacity-30 transition-colors duration-150"
          disabled={zoom <= MIN_ZOOM}
          aria-label="缩小"
        ><ZoomOut size="12" strokeWidth={1.75} /></button>
        <button
          onclick={reset}
          class="px-1.5 h-6 rounded text-[10px] font-mono text-zinc-300 hover:bg-zinc-800 hover:text-zinc-100 tabular-nums transition-colors duration-150"
          aria-label="重置缩放"
          title="重置缩放（0）"
        >{Math.round(zoom * 100)}%</button>
        <button
          onclick={() => zoomBy(1.25)}
          class="w-6 h-6 grid place-items-center rounded text-zinc-300 hover:bg-zinc-800 hover:text-zinc-100 disabled:opacity-30 transition-colors duration-150"
          disabled={zoom >= MAX_ZOOM}
          aria-label="放大"
        ><ZoomIn size="12" strokeWidth={1.75} /></button>
        <span class="w-px h-3 bg-zinc-700 mx-0.5"></span>
        <button
          onclick={reset}
          class="w-6 h-6 grid place-items-center rounded text-zinc-300 hover:bg-zinc-800 hover:text-zinc-100 transition-colors duration-150"
          aria-label="适应窗口"
        ><Maximize2 size="11" strokeWidth={1.75} /></button>
      </div>
      <button
        onclick={download}
        class="flex items-center gap-1.5 px-2.5 py-1 rounded text-zinc-300 hover:bg-zinc-800 hover:text-zinc-100 text-xs font-medium transition-colors duration-150"
        aria-label="下载"
      >
        <Download size="12" strokeWidth={1.75} /> 下载
      </button>
      <button
        onclick={onClose}
        class="flex items-center gap-1.5 px-2.5 py-1 rounded text-zinc-300 hover:bg-zinc-800 hover:text-zinc-100 text-xs font-medium transition-colors duration-150"
        aria-label="关闭"
      >
        <X size="12" strokeWidth={1.75} /> 关闭
        <kbd class="text-[10px] text-zinc-500 ml-0.5 font-mono">ESC</kbd>
      </button>
    </div>
  </div>

  <!-- Image area + nav buttons -->
  <div
    class="flex-1 grid place-items-center min-h-0 relative overflow-hidden select-none"
    style="cursor: {dragging ? 'grabbing' : 'grab'}"
    onwheel={onWheel}
    onmousedown={onMouseDown}
    onmousemove={onMouseMove}
    onmouseup={onMouseUp}
    onmouseleave={onMouseUp}
    ondblclick={onDoubleClick}
    role="presentation"
  >
    <button
      onclick={(e) => { e.stopPropagation(); prev(); }}
      disabled={!hasPrev}
      class="absolute left-3 md:left-6 top-1/2 -translate-y-1/2 w-10 h-10 grid place-items-center rounded-full bg-zinc-900/60 text-zinc-100 transition-colors duration-150 backdrop-blur z-10
             {hasPrev ? 'hover:bg-zinc-800' : 'opacity-30 cursor-default'}"
      aria-label="上一张"
    >
      <ChevronLeft size="18" strokeWidth={1.75} />
    </button>
    {#if current}
      {#if imgLoading}
        <div class="absolute inset-0 grid place-items-center z-[4] pointer-events-none" aria-hidden="true">
          <Loader2 size={32} strokeWidth={1.75} class="text-zinc-400 animate-spin" />
        </div>
      {/if}
      <img
        src={imgSrc ?? current.url}
        alt={current.name}
        draggable="false"
        onload={onImgLoad}
        onerror={onImgError}
        class="max-w-full max-h-full rounded-lg object-contain ring-1 ring-zinc-800/50 pointer-events-none transition-opacity duration-150 {imgLoading ? 'opacity-0' : 'opacity-100'}"
        style="transform: translate({panX}px, {panY}px) scale({zoom}); transition: {dragging ? 'none' : 'transform 150ms ease-out'}; will-change: {isInteracting ? 'transform' : 'auto'};"
      />
      {#if imgFailed}
        <div role="alert" class="absolute inset-0 grid place-items-center z-[4] bg-zinc-950/40 backdrop-blur-[1px]">
          <div class="flex flex-col items-center text-center px-6">
            <ImageOff size={48} strokeWidth={1.25} class="text-zinc-500" />
            <p class="text-sm text-zinc-300 mt-3">加载失败</p>
            <p class="text-2xs text-zinc-500 mt-1 truncate max-w-[280px]">{current.name}</p>
            <button
              type="button"
              onclick={() => { reloadImage(); onRetry?.(); }}
              class="mt-4 inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-zinc-800 text-zinc-100 text-sm hover:bg-zinc-700 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950"
            >
              <RefreshCw size={12} strokeWidth={1.75} />
              重试
            </button>
          </div>
        </div>
      {/if}
    {/if}
    {#if zoomBubbleVisible}
      <div
        role="status" aria-live="polite" aria-atomic="true"
        class="absolute top-[35%] left-1/2 -translate-x-1/2 -translate-y-1/2 z-[5]
               bg-zinc-900/85 backdrop-blur-sm ring-1 ring-zinc-700/60 rounded-full
               px-4 py-2 shadow-lg text-md font-mono tabular-nums font-medium text-zinc-100
               transition-opacity duration-300 ease-out motion-reduce:transition-none"
      >
        {zoomBubbleText}
      </div>
    {/if}
    <button
      onclick={(e) => { e.stopPropagation(); next(); }}
      disabled={!hasNext}
      class="absolute right-3 md:right-6 top-1/2 -translate-y-1/2 w-10 h-10 grid place-items-center rounded-full bg-zinc-900/60 text-zinc-100 transition-colors duration-150 backdrop-blur z-10
             {hasNext ? 'hover:bg-zinc-800' : 'opacity-30 cursor-default'}"
      aria-label="下一张"
    >
      <ChevronRight size="18" strokeWidth={1.75} />
    </button>
  </div>

  <!-- Footer hint -->
  <div class="text-center pb-3 text-[10px] text-zinc-400 tabular-nums px-3">
    ← → 切换 · 滚轮缩放 · 双击切换 · 0 重置 · ESC 关闭
  </div>
</div>
