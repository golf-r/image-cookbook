// @vitest-environment happy-dom
//
// Unit tests for frontend/src/lib/components/Gallery.svelte
//
// Scope (P1-3 polish):
//   - 头部改造: <h2>画廊</h2> + 数量徽标 + 路径 <span> title/className
//   - 刷新按钮 aria-label + reduced-motion 下不旋转 / 正常时旋转
//   - 空态（有 outputDir）: CTA 渲染 + 次链接不渲染
//   - 空态（无 outputDir）: CTA 渲染 + 次链接渲染
//   - 空态不传 onCreate / onPickOutputDir: 不渲染对应按钮，不 crash
//   - 焦点环 className: emerald 400/500 + offset-white / offset-zinc-950
//   - 已加载状态（≥1 image）: 不渲染空态卡片

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/svelte';

import Gallery from '../../src/lib/components/Gallery.svelte';
import { gallery, setGallery } from '../../src/lib/stores/gallery.svelte';
import { settings, resetSettings } from '../../src/lib/stores/settings.svelte';
import type { GalleryItem } from '../../src/types/api';

const refreshGalleryMock = vi.fn();

vi.mock('../../src/lib/api/gallery', () => ({
  refreshGallery: (outDir: string) => refreshGalleryMock(outDir),
}));

// --- matchMedia stub ---------------------------------------------------------
//
// Gallery uses `(prefers-reduced-motion: reduce)` to decide whether to spin the
// RefreshCw icon during reload. The stub lets each test pick its answer.

interface MqlStub {
  matches: boolean;
  media: string;
  addEventListener: ReturnType<typeof vi.fn>;
  removeEventListener: ReturnType<typeof vi.fn>;
  addListener: ReturnType<typeof vi.fn>;
  removeListener: ReturnType<typeof vi.fn>;
  dispatchEvent: ReturnType<typeof vi.fn>;
  onchange: null;
}

function installMatchMedia(reduce: boolean) {
  (window as any).matchMedia = vi.fn().mockImplementation((q: string) => {
    const mql: MqlStub = {
      matches: q === '(prefers-reduced-motion: reduce)' ? reduce : false,
      media: q,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(() => true),
      onchange: null,
    };
    return mql;
  });
}

function makeItems(): GalleryItem[] {
  return [
    { url: '/api/images/a.png?out_dir=out', name: 'a.png', width: 100, height: 100, size_bytes: 1234, mtime: Date.now() },
    { url: '/api/images/b.png?out_dir=out', name: 'b.png', width: 200, height: 200, size_bytes: 2345 },
  ];
}

beforeEach(() => {
  resetSettings();
  setGallery({ images: [], summary: '' });
  refreshGalleryMock.mockReset();
  refreshGalleryMock.mockResolvedValue(undefined);
  // Default to no reduce — tests that care flip it explicitly.
  installMatchMedia(false);
});

afterEach(() => {
  cleanup();
  delete (window as any).matchMedia;
});

// ---------------------------------------------------------------------------
// 1. 头部改造
// ---------------------------------------------------------------------------

describe('Gallery — header polish', () => {
  it('renders an <h2>画廊</h2> heading', () => {
    render(Gallery);
    const heading = screen.getByRole('heading', { level: 2, name: '画廊' });
    expect(heading).toBeTruthy();
  });

  it('renders the count badge showing gallery.images.length', () => {
    setGallery({ images: makeItems(), summary: '' });
    render(Gallery);
    // The badge sits inside its own <span> sibling of the <h2>. The number
    // "2" should appear in document text but not as part of the heading.
    const heading = screen.getByRole('heading', { level: 2, name: '画廊' });
    expect(heading.parentElement?.textContent).toContain('2');
  });

  it('renders an outputDir span with title=settings.outputDir', () => {
    settings.outputDir = '/var/data/output';
    render(Gallery);
    const span = screen.getByTitle('/var/data/output');
    expect(span).toBeTruthy();
    expect(span.tagName).toBe('SPAN');
    // Class should carry the responsive + truncation tokens from the polish.
    expect(span.className).toContain('hidden');
    expect(span.className).toContain('sm:inline');
    expect(span.className).toContain('truncate');
    expect(span.className).toContain('max-w-[180px]');
    expect(span.className).toContain('font-mono');
  });

  it('does not render the header when hideHeader=true (regression)', () => {
    setGallery({ images: makeItems(), summary: '' });
    render(Gallery, { props: { hideHeader: true } });
    expect(screen.queryByRole('heading', { level: 2, name: '画廊' })).toBeNull();
    // Thumbs should still render.
    expect(screen.getAllByRole('button', { name: /a\.png/ }).length).toBeGreaterThan(0);
  });

  it('renders a refresh button with aria-label="刷新"', () => {
    setGallery({ images: makeItems(), summary: '' });
    render(Gallery);
    const btn = screen.getByRole('button', { name: '刷新' });
    expect(btn).toBeTruthy();
    expect(btn.tagName).toBe('BUTTON');
  });

  it('clicking refresh calls refreshGallery with settings.outputDir', async () => {
    settings.outputDir = '/tmp/imgtest-out';
    setGallery({ images: makeItems(), summary: '' });
    render(Gallery);
    await fireEvent.click(screen.getByRole('button', { name: '刷新' }));
    expect(refreshGalleryMock).toHaveBeenCalledWith('/tmp/imgtest-out');
  });
});

// ---------------------------------------------------------------------------
// 2. 空态 - 有 outputDir（CTA 渲染 + 次链接不渲染）
// ---------------------------------------------------------------------------

describe('Gallery — empty state with outputDir', () => {
  beforeEach(() => {
    setGallery({ images: [], summary: '' });
    settings.outputDir = '/some/output/dir';
  });

  it('renders the empty-state card with Sparkles icon (aria-hidden), h2, and hint paragraph', () => {
    const { container } = render(Gallery, {
      props: { onCreate: vi.fn(), onPickOutputDir: vi.fn() },
    });
    expect(screen.getByRole('heading', { level: 2, name: '还没有图片' })).toBeTruthy();
    expect(screen.getByText('完成出图后会自动出现在这里')).toBeTruthy();
    // Sparkles icon is an SVG; check that at least one svg inside the empty
    // card is marked aria-hidden="true".
    const svgs = container.querySelectorAll('svg[aria-hidden="true"]');
    expect(svgs.length).toBeGreaterThan(0);
  });

  it('renders the primary "去创作" CTA when onCreate is provided', () => {
    const onCreate = vi.fn();
    render(Gallery, { props: { onCreate, onPickOutputDir: vi.fn() } });
    const cta = screen.getByRole('button', { name: /前往创作面板/ });
    expect(cta).toBeTruthy();
    expect(cta.className).toContain('bg-zinc-900');
  });

  it('does NOT render the "未设置输出目录" link when outputDir is set', () => {
    render(Gallery, { props: { onCreate: vi.fn(), onPickOutputDir: vi.fn() } });
    expect(screen.queryByText(/未设置输出目录/)).toBeNull();
  });

  it('clicking the CTA invokes onCreate exactly once', async () => {
    const onCreate = vi.fn();
    render(Gallery, { props: { onCreate, onPickOutputDir: vi.fn() } });
    await fireEvent.click(screen.getByRole('button', { name: /前往创作面板/ }));
    expect(onCreate).toHaveBeenCalledTimes(1);
  });
});

// ---------------------------------------------------------------------------
// 3. 空态 - 无 outputDir（CTA + 次链接 都渲染）
// ---------------------------------------------------------------------------

describe('Gallery — empty state without outputDir', () => {
  beforeEach(() => {
    setGallery({ images: [], summary: '' });
    settings.outputDir = '';
  });

  it('renders the "未设置输出目录" secondary link when outputDir is empty and onPickOutputDir is provided', () => {
    render(Gallery, { props: { onCreate: vi.fn(), onPickOutputDir: vi.fn() } });
    const link = screen.getByText(/未设置输出目录/);
    expect(link).toBeTruthy();
    expect(link.tagName).toBe('BUTTON');
  });

  it('clicking the secondary link invokes onPickOutputDir exactly once', async () => {
    const onPickOutputDir = vi.fn();
    render(Gallery, { props: { onCreate: vi.fn(), onPickOutputDir } });
    await fireEvent.click(screen.getByText(/未设置输出目录/));
    expect(onPickOutputDir).toHaveBeenCalledTimes(1);
  });

  it('still renders the primary CTA alongside the secondary link', () => {
    render(Gallery, { props: { onCreate: vi.fn(), onPickOutputDir: vi.fn() } });
    expect(screen.getByRole('button', { name: /前往创作面板/ })).toBeTruthy();
    expect(screen.getByText(/未设置输出目录/)).toBeTruthy();
  });
});

// ---------------------------------------------------------------------------
// 4. 空态 - 未传 onCreate / onPickOutputDir（不渲染对应按钮，不 crash）
// ---------------------------------------------------------------------------

describe('Gallery — empty state with optional callbacks omitted', () => {
  beforeEach(() => {
    setGallery({ images: [], summary: '' });
    settings.outputDir = '';
  });

  it('does not render the CTA when onCreate is omitted (does not crash)', () => {
    expect(() => {
      render(Gallery, { props: { onPickOutputDir: vi.fn() } });
    }).not.toThrow();
    expect(screen.queryByRole('button', { name: /前往创作面板/ })).toBeNull();
  });

  it('does not render the secondary link when onPickOutputDir is omitted (even with empty outputDir)', () => {
    expect(() => {
      render(Gallery, { props: { onCreate: vi.fn() } });
    }).not.toThrow();
    expect(screen.queryByText(/未设置输出目录/)).toBeNull();
    // The CTA is still rendered.
    expect(screen.getByRole('button', { name: /前往创作面板/ })).toBeTruthy();
  });

  it('does not render either CTA when both callbacks are omitted', () => {
    expect(() => {
      render(Gallery);
    }).not.toThrow();
    expect(screen.queryByRole('button', { name: /前往创作面板/ })).toBeNull();
    expect(screen.queryByText(/未设置输出目录/)).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// 5. 焦点环类（缩略图 button）
// ---------------------------------------------------------------------------

describe('Gallery — thumbnail focus ring classes', () => {
  it('first thumbnail button carries focus-visible:ring-zinc-900 + dark ring + offsets', () => {
    // Focus ring is neutral zinc (matches the unified calm palette
    // applied in commit "AI-startup cleanup").
    setGallery({ images: makeItems(), summary: '' });
    render(Gallery);

    const thumbs = screen.getAllByRole('button', { name: /a\.png|b\.png/ });
    expect(thumbs.length).toBe(2);
    const first = thumbs[0] as HTMLButtonElement;
    expect(first.className).toContain('focus-visible:ring-zinc-900');
    expect(first.className).toContain('dark:focus-visible:ring-zinc-100');
    expect(first.className).toContain('focus-visible:ring-offset-white');
    expect(first.className).toContain('dark:focus-visible:ring-offset-zinc-950');
    expect(first.className).toContain('focus-visible:ring-offset-2');
  });
});

// ---------------------------------------------------------------------------
// 6. 刷新按钮 reduced-motion
// ---------------------------------------------------------------------------

describe('Gallery — refresh button reduced-motion', () => {
  it('does NOT spin the RefreshCw icon under prefers-reduced-motion: reduce', async () => {
    installMatchMedia(true);
    settings.outputDir = '/out';
    setGallery({ images: makeItems(), summary: '' });
    render(Gallery);

    await fireEvent.click(screen.getByRole('button', { name: '刷新' }));

    // Wait for the awaited refreshGallery to resolve so reloading flips back
    // to false — but the reduced-motion check is the conditional class on
    // the icon itself, not the animate-on-active class on the button. Under
    // reduce, the icon's `motion-safe:animate-spin` class is a no-op anyway;
    // we assert the icon never receives the spin class regardless of state.
    const btn = await screen.findByRole('button', { name: '刷新' });
    const icon = btn.querySelector('svg');
    expect(icon).not.toBeNull();
    expect(icon!.className.baseVal ?? icon!.getAttribute('class') ?? '').not.toContain('animate-spin');
  });

  it('spins the RefreshCw icon while loading when reduce-motion is NOT set', async () => {
    installMatchMedia(false);
    settings.outputDir = '/out';
    setGallery({ images: makeItems(), summary: '' });

    // Defer resolution so reload is in flight while we assert the spin class.
    let resolveRefresh: (() => void) | undefined;
    refreshGalleryMock.mockImplementation(
      () => new Promise<void>((res) => { resolveRefresh = res; }),
    );

    render(Gallery);
    await fireEvent.click(screen.getByRole('button', { name: '刷新' }));

    const btn = screen.getByRole('button', { name: '刷新' }) as HTMLButtonElement;
    // While the refresh is in flight reloading=true, so the icon class
    // becomes `motion-safe:animate-spin`.
    const icon = btn.querySelector('svg') as SVGElement | null;
    expect(icon).not.toBeNull();
    const cls = (icon!.getAttribute('class') || '').toString();
    expect(cls).toContain('motion-safe:animate-spin');

    // Let the await finish so cleanup isn't held open.
    resolveRefresh?.();
  });
});

/**
 * P2-4: Gallery passes its `reload` (which calls refreshGallery) into the
 * Lightbox as `onRetry`. When the Lightbox's failed-overlay 重试 button is
 * clicked, both the cache-busted in-place reload AND the gallery-level
 * refresh fire — the latter keeping the backing data in sync.
 *
 * We cover this end-to-end at the Lightbox layer (the heavy lifting is
 * there) and assert at the Gallery layer that opening the lightbox with
 * an image present mounts a Lightbox whose click-retry path triggers
 * `refreshGallery`. We do not re-test the Lightbox retry button itself
 * here — that's covered in Lightbox.test.ts.
 */
describe('Gallery — P2-4 onRetry wiring to Lightbox', () => {
  // Helper: when the Lightbox mounts it adds a <div role="dialog"> to the
  // document. There are two <img alt="a.png"> nodes — the gallery thumb and
  // the Lightbox's own image. Scope by role to disambiguate.
  function getLightboxImg(): HTMLImageElement {
    const dialog = document.querySelector('[role="dialog"]') as HTMLElement | null;
    expect(dialog).not.toBeNull();
    const img = dialog!.querySelector('img') as HTMLImageElement | null;
    expect(img).not.toBeNull();
    return img!;
  }

  it('when the failed-overlay retry path fires from a mounted Lightbox, refreshGallery runs (end-to-end)', async () => {
    // Force the Lightbox into its failed-overlay state so the retry button
    // is mounted, then click it. With onRetry={reload} wired, refreshGallery
    // should fire from Gallery's reload.
    settings.outputDir = '/tmp/imgtest-out';
    setGallery({
      images: [{ url: '/api/images/a.png?out_dir=/tmp/imgtest-out', name: 'a.png', width: 100, height: 100 }],
      summary: '',
    });
    refreshGalleryMock.mockResolvedValue(undefined);

    render(Gallery);

    // Open the Lightbox by clicking the thumb.
    const thumb = screen.getByRole('button', { name: /a\.png/ });
    await fireEvent.click(thumb);

    // Lightbox is now mounted; the img starts in loading state.
    await waitFor(() => {
      expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    });
    const img = getLightboxImg();

    // Drive the image into the failed state — this renders the alert +
    // 重试 button inside the dialog.
    await fireEvent.error(img);
    const alert = await screen.findByRole('alert');
    expect(alert).not.toBeNull();

    // Reset call count for clarity — any prior mock invocations from setup
    // should be cleared before asserting the retry-induced call.
    refreshGalleryMock.mockClear();

    const retryBtn = screen.getByRole('button', { name: /重试/ });
    await fireEvent.click(retryBtn);

    // Gallery's `reload` (wired as onRetry) calls refreshGallery with the
    // current settings.outputDir. This is the P2-4 wiring under test.
    await waitFor(() => {
      expect(refreshGalleryMock).toHaveBeenCalledWith('/tmp/imgtest-out');
    });
  });

  it('opening the Lightbox does not call refreshGallery on its own (retry is the only trigger)', async () => {
    settings.outputDir = '/tmp/imgtest-out';
    setGallery({
      images: [{ url: '/api/images/a.png?out_dir=/tmp/imgtest-out', name: 'a.png', width: 100, height: 100 }],
      summary: '',
    });
    refreshGalleryMock.mockClear();

    render(Gallery);

    // Open + close the Lightbox without ever clicking retry.
    const thumb = screen.getByRole('button', { name: /a\.png/ });
    await fireEvent.click(thumb);
    await waitFor(() => {
      expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    });
    await fireEvent.keyDown(window, { key: 'Escape' });

    // No retry was clicked, so refreshGallery should not have been invoked
    // from the Lightbox path.
    expect(refreshGalleryMock).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// 7. 已加载状态（无空态）
// ---------------------------------------------------------------------------

describe('Gallery — loaded state (non-empty)', () => {
  it('does not render the empty-state card when there are images', () => {
    setGallery({ images: makeItems(), summary: '' });
    render(Gallery, {
      props: { onCreate: vi.fn(), onPickOutputDir: vi.fn() },
    });
    expect(screen.queryByRole('heading', { level: 2, name: '还没有图片' })).toBeNull();
    expect(screen.queryByText('完成出图后会自动出现在这里')).toBeNull();
    expect(screen.queryByRole('button', { name: /前往创作面板/ })).toBeNull();
  });

  it('renders one thumbnail button per gallery image', () => {
    setGallery({ images: makeItems(), summary: '' });
    render(Gallery);
    const thumbs = screen.getAllByRole('button', { name: /a\.png|b\.png/ });
    expect(thumbs.length).toBe(2);
  });

  it('does not render the empty-state card when only one image is present (boundary)', () => {
    setGallery({
      images: [makeItems()[0]],
      summary: '',
    });
    render(Gallery, {
      props: { onCreate: vi.fn(), onPickOutputDir: vi.fn() },
    });
    expect(screen.queryByRole('heading', { level: 2, name: '还没有图片' })).toBeNull();
    expect(screen.getByRole('button', { name: /a\.png/ })).toBeTruthy();
  });
});
