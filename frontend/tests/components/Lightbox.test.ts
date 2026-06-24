// @vitest-environment happy-dom
//
// Unit tests for frontend/src/lib/components/Lightbox.svelte

import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/svelte';
import Lightbox from '../../src/lib/components/Lightbox.svelte';
import type { GalleryItem } from '../../src/types/api';

function makeItems(): GalleryItem[] {
  return [
    { url: '/img/a.png', name: 'a.png', width: 100, height: 100, size_bytes: 1234, mtime: Date.now() },
    { url: '/img/b.png', name: 'b.png', width: 200, height: 200, size_bytes: 2345 },
    { url: '/img/c.png', name: 'c.png', width: 300, height: 300 },
  ];
}

beforeEach(() => {
  // Ensure body overflow is in a known state per test
  document.body.style.overflow = '';
});

afterEach(() => {
  cleanup();
  // The component's onDestroy normally restores this, but be defensive in case
  // a test renders and assertion fails before unmount.
  document.body.style.overflow = '';
});

describe('Lightbox — rendering', () => {
  it('renders the current image alt and filename when index=0', () => {
    const items = makeItems();
    const onClose = vi.fn();
    render(Lightbox, { props: { items, index: 0, onClose } });

    // Alt-based image lookup
    expect(screen.getByAltText('a.png')).toBeTruthy();
    // Filename appears in the top bar
    expect(screen.getAllByText('a.png').length).toBeGreaterThan(0);
  });
});

describe('Lightbox — keyboard navigation', () => {
  it('ArrowRight from first navigates to next image (b.png)', async () => {
    const items = makeItems();
    const onClose = vi.fn();
    render(Lightbox, { props: { items, index: 0, onClose } });

    // The component listens via <svelte:window onkeydown>, so dispatch on window.
    await fireEvent.keyDown(window, { key: 'ArrowRight' });

    await waitFor(() => {
      expect(screen.getByAltText('b.png')).toBeTruthy();
    });
  });

  it('ArrowLeft on the first item is a no-op (still shows a.png)', async () => {
    const items = makeItems();
    const onClose = vi.fn();
    render(Lightbox, { props: { items, index: 0, onClose } });

    await fireEvent.keyDown(window, { key: 'ArrowLeft' });
    // Should still be on a.png
    expect(screen.getByAltText('a.png')).toBeTruthy();
    expect(screen.queryByAltText('b.png')).toBeNull();
  });

  it('ArrowRight on the last item is a no-op', async () => {
    const items = makeItems();
    const onClose = vi.fn();
    render(Lightbox, { props: { items, index: items.length - 1, onClose } });

    await fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(screen.getByAltText('c.png')).toBeTruthy();
  });

  it('ArrowLeft from a middle item goes back', async () => {
    const items = makeItems();
    const onClose = vi.fn();
    render(Lightbox, { props: { items, index: 1, onClose } });
    expect(screen.getByAltText('b.png')).toBeTruthy();

    await fireEvent.keyDown(window, { key: 'ArrowLeft' });
    await waitFor(() => {
      expect(screen.getByAltText('a.png')).toBeTruthy();
    });
  });
});

describe('Lightbox — close', () => {
  it('Escape calls onClose', async () => {
    const items = makeItems();
    const onClose = vi.fn();
    render(Lightbox, { props: { items, index: 0, onClose } });

    await fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('clicking the close button calls onClose', async () => {
    const items = makeItems();
    const onClose = vi.fn();
    render(Lightbox, { props: { items, index: 0, onClose } });

    const closeBtn = screen.getByRole('button', { name: /关闭/ });
    await fireEvent.click(closeBtn);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('Lightbox — zoom', () => {
  it('clicking zoom-in / zoom-out updates the displayed percentage', async () => {
    const items = makeItems();
    const onClose = vi.fn();
    render(Lightbox, { props: { items, index: 0, onClose } });

    // Reset-zoom button doubles as the percentage display ("100%").
    // Use the button role to disambiguate from any transient bubble.
    const pctButton = () => screen.getByRole('button', { name: '重置缩放' });
    expect(pctButton().textContent?.trim()).toBe('100%');

    const zoomIn = screen.getByRole('button', { name: '放大' });
    await fireEvent.click(zoomIn);
    // 1 * 1.25 = 1.25 → "125%"
    await waitFor(() => {
      expect(pctButton().textContent?.trim()).toBe('125%');
    });

    const zoomOut = screen.getByRole('button', { name: '缩小' });
    await fireEvent.click(zoomOut);
    // 1.25 / 1.25 = 1.0 → "100%"
    await waitFor(() => {
      expect(pctButton().textContent?.trim()).toBe('100%');
    });
  });
});

describe('Lightbox — zoom bubble (P1-5)', () => {
  // The bubble uses a 1200 ms timeout — we drive it via vi.useFakeTimers so the
  // tests stay fast and deterministic.
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  function getBubble(): HTMLElement | null {
    return document.querySelector('[role="status"][aria-live="polite"]');
  }

  it('clicking zoom-in shows the bubble with the new percentage', async () => {
    const items = makeItems();
    const onClose = vi.fn();
    render(Lightbox, { props: { items, index: 0, onClose } });

    // Initially: no bubble.
    expect(getBubble()).toBeNull();

    const zoomIn = screen.getByRole('button', { name: '放大' });
    await fireEvent.click(zoomIn);

    const bubble = getBubble();
    expect(bubble).not.toBeNull();
    expect(bubble!.textContent?.trim()).toBe('125%');
    expect(bubble!.getAttribute('aria-live')).toBe('polite');
    expect(bubble!.getAttribute('aria-atomic')).toBe('true');
  });

  it('the bubble auto-hides after 1.2 s', async () => {
    const items = makeItems();
    const onClose = vi.fn();
    render(Lightbox, { props: { items, index: 0, onClose } });

    await fireEvent.click(screen.getByRole('button', { name: '放大' }));
    expect(getBubble()).not.toBeNull();

    // Advance just past the 1200 ms threshold.
    vi.advanceTimersByTime(1200);

    // The component's onDestroy clears the timers; the bubble's own timeout
    // fires at 1200 ms exactly and toggles visibility off. Allow the next
    // microtask tick to flush.
    await Promise.resolve();
    expect(getBubble()).toBeNull();
  });

  it('the bubble stays visible if the user keeps clicking zoom-in within 1.2 s', async () => {
    const items = makeItems();
    const onClose = vi.fn();
    render(Lightbox, { props: { items, index: 0, onClose } });

    const zoomIn = screen.getByRole('button', { name: '放大' });

    // Click 5 times in quick succession, advancing only 500 ms between clicks.
    for (let i = 0; i < 5; i++) {
      await fireEvent.click(zoomIn);
      vi.advanceTimersByTime(500);
    }

    // Total elapsed: 2500 ms, but each click reset the timer — the most recent
    // reset was 500 ms ago, so the bubble should still be visible.
    expect(getBubble()).not.toBeNull();
  });

  it('pressing "+" shows the bubble', async () => {
    const items = makeItems();
    const onClose = vi.fn();
    render(Lightbox, { props: { items, index: 0, onClose } });

    expect(getBubble()).toBeNull();
    await fireEvent.keyDown(window, { key: '+' });
    expect(getBubble()).not.toBeNull();
    expect(getBubble()!.textContent?.trim()).toBe('125%');
  });

  it('pressing "-" shows the bubble with a smaller percentage', async () => {
    const items = makeItems();
    const onClose = vi.fn();
    render(Lightbox, { props: { items, index: 0, onClose } });

    // First zoom in so we have headroom to zoom out.
    await fireEvent.click(screen.getByRole('button', { name: '放大' }));
    vi.advanceTimersByTime(1200);
    await Promise.resolve();
    expect(getBubble()).toBeNull();

    await fireEvent.keyDown(window, { key: '-' });
    expect(getBubble()).not.toBeNull();
    expect(getBubble()!.textContent?.trim()).toBe('100%');
  });

  it('pressing "0" shows the bubble with 100%', async () => {
    const items = makeItems();
    const onClose = vi.fn();
    render(Lightbox, { props: { items, index: 0, onClose } });

    // Zoom in first.
    await fireEvent.click(screen.getByRole('button', { name: '放大' }));
    vi.advanceTimersByTime(1200);
    await Promise.resolve();
    expect(getBubble()).toBeNull();

    await fireEvent.keyDown(window, { key: '0' });
    expect(getBubble()).not.toBeNull();
    expect(getBubble()!.textContent?.trim()).toBe('100%');
  });
});

describe('Lightbox — focus trap', () => {
  it('on mount, focus lands on a focusable element inside the dialog', async () => {
    const items = makeItems();
    const onClose = vi.fn();
    const { container } = render(Lightbox, { props: { items, index: 0, onClose } });

    const dialog = container.querySelector('[role="dialog"]') as HTMLElement | null;
    expect(dialog).toBeTruthy();

    // The component defers initial focus via setTimeout(0) — wait for it.
    await waitFor(
      () => {
        const active = document.activeElement as HTMLElement | null;
        expect(active && dialog!.contains(active)).toBe(true);
      },
      { timeout: 1000 },
    );
  });
});

describe('Lightbox — prev/next disabled boundaries (R4)', () => {
  it('first image: prev button is rendered but disabled, next is enabled', () => {
    const items = makeItems();
    const onClose = vi.fn();
    render(Lightbox, { props: { items, index: 0, onClose } });

    const prevBtn = screen.getByRole('button', { name: '上一张' }) as HTMLButtonElement;
    const nextBtn = screen.getByRole('button', { name: '下一张' }) as HTMLButtonElement;

    expect(prevBtn).toBeTruthy();
    expect(prevBtn.disabled).toBe(true);
    expect(nextBtn.disabled).toBe(false);
  });

  it('last image: next button is rendered but disabled, prev is enabled', () => {
    const items = makeItems();
    const onClose = vi.fn();
    render(Lightbox, { props: { items, index: items.length - 1, onClose } });

    const prevBtn = screen.getByRole('button', { name: '上一张' }) as HTMLButtonElement;
    const nextBtn = screen.getByRole('button', { name: '下一张' }) as HTMLButtonElement;

    expect(nextBtn).toBeTruthy();
    expect(nextBtn.disabled).toBe(true);
    expect(prevBtn.disabled).toBe(false);
  });

  it('middle image: both prev and next are enabled', () => {
    const items = makeItems();
    const onClose = vi.fn();
    render(Lightbox, { props: { items, index: 1, onClose } });

    const prevBtn = screen.getByRole('button', { name: '上一张' }) as HTMLButtonElement;
    const nextBtn = screen.getByRole('button', { name: '下一张' }) as HTMLButtonElement;

    expect(prevBtn.disabled).toBe(false);
    expect(nextBtn.disabled).toBe(false);
  });
});

describe('Lightbox — boundary conditions', () => {
  it('does not crash with empty items array', () => {
    const onClose = vi.fn();
    expect(() => {
      render(Lightbox, { props: { items: [], index: 0, onClose } });
    }).not.toThrow();
    // No <img> rendered (no current item), but the dialog itself is present.
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('does not crash when index is out of range', () => {
    const items = makeItems();
    const onClose = vi.fn();
    expect(() => {
      render(Lightbox, { props: { items, index: 999, onClose } });
    }).not.toThrow();
  });
});

describe('Lightbox — loading spinner (P1-5)', () => {
  function getSpinnerEl(): Element | null {
    // The spinner wrapper is `aria-hidden="true"` and contains the Loader2 svg
    // with the `animate-spin` class.
    const candidates = Array.from(document.querySelectorAll('[aria-hidden="true"]'));
    for (const c of candidates) {
      if (c.querySelector('.animate-spin')) return c;
    }
    return null;
  }

  it('shows a Loader2 spinner (animate-spin) before the image loads', () => {
    const items = makeItems();
    const onClose = vi.fn();
    render(Lightbox, { props: { items, index: 0, onClose } });

    const spinner = getSpinnerEl();
    expect(spinner).not.toBeNull();
    const svg = spinner!.querySelector('svg');
    expect(svg).not.toBeNull();
    expect(svg!.className.baseVal || svg!.getAttribute('class')).toContain('animate-spin');
  });

  it('hides the spinner once the image fires its `load` event', async () => {
    const items = makeItems();
    const onClose = vi.fn();
    render(Lightbox, { props: { items, index: 0, onClose } });

    expect(getSpinnerEl()).not.toBeNull();

    const img = screen.getByAltText('a.png') as HTMLImageElement;
    await fireEvent.load(img);

    await waitFor(() => {
      expect(getSpinnerEl()).toBeNull();
    });
  });

  it('hides the spinner and shows the failed fallback on image `error`', async () => {
    const items = makeItems();
    const onClose = vi.fn();
    render(Lightbox, { props: { items, index: 0, onClose } });

    const img = screen.getByAltText('a.png') as HTMLImageElement;
    await fireEvent.error(img);

    await waitFor(() => {
      expect(getSpinnerEl()).toBeNull();
      expect(screen.queryByRole('alert')).not.toBeNull();
    });
  });
});

describe('Lightbox — failed fallback (P1-5)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('after error: shows ImageOff + 加载失败 + filename + retry button, role=alert', async () => {
    const items = makeItems();
    const onClose = vi.fn();
    render(Lightbox, { props: { items, index: 0, onClose } });

    const img = screen.getByAltText('a.png') as HTMLImageElement;
    await fireEvent.error(img);

    const alert = await screen.findByRole('alert');
    expect(alert).not.toBeNull();

    // Filename appears in the top bar AND inside the alert.
    expect(alert.textContent).toContain('a.png');
    // The retry button uses the text "重试".
    const retryBtn = screen.getByRole('button', { name: /重试/ });
    expect(retryBtn).toBeTruthy();
  });

  it('clicking 重试 rewrites img src with ?t=<Date.now()> cache-bust', async () => {
    const items = makeItems();
    const onClose = vi.fn();

    // Pin Date.now() to a deterministic value so we can assert the cache-bust.
    vi.setSystemTime(new Date('2026-06-23T12:34:56.000Z'));
    const ts = Date.now();

    render(Lightbox, { props: { items, index: 0, onClose } });

    const img = screen.getByAltText('a.png') as HTMLImageElement;
    await fireEvent.error(img);

    await screen.findByRole('alert');

    // Sanity: src is the original URL (no cache-bust yet).
    expect(img.getAttribute('src')).toBe('/img/a.png');

    await fireEvent.click(screen.getByRole('button', { name: /重试/ }));

    // After reloadImage, src should contain ?t=<timestamp>.
    const newSrc = img.getAttribute('src') ?? '';
    expect(newSrc).toContain('/img/a.png');
    expect(newSrc).toContain(`t=${ts}`);
  });
});

/**
 * P2-4 coverage: the failed-overlay retry button now also calls an optional
 * `onRetry` prop so parents (e.g. Gallery) can refresh their backing data
 * alongside the in-place cache-busted reloadImage.
 *
 * Pinned contract:
 *   - `onRetry` is optional — clicking 重试 without it must not throw.
 *   - With `onRetry` provided, clicking 重试 invokes it exactly once.
 *   - The cache-busted src rewrite still happens (covered above) — these
 *     tests only assert the callback side-effect is wired.
 */
describe('Lightbox — onRetry prop (P2-4)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('does not throw when clicking 重试 without onRetry (optional callback)', async () => {
    const items = makeItems();
    const onClose = vi.fn();

    render(Lightbox, { props: { items, index: 0, onClose } /* onRetry omitted */ });

    const img = screen.getByAltText('a.png') as HTMLImageElement;
    await fireEvent.error(img);
    await screen.findByRole('alert');

    // No throw, no callback wired. The cache-bust src swap still occurs —
    // we deliberately do NOT assert anything about the src, since the
    // optional-callback contract is purely about the `?.()` site not blowing
    // up when onRetry is undefined.
    await expect(
      fireEvent.click(screen.getByRole('button', { name: /重试/ })),
    ).resolves.not.toThrow();
    // The src was rewritten by reloadImage — proves the click handler ran.
    expect(img.getAttribute('src') ?? '').toMatch(/\?t=/);
  });

  it('invokes onRetry exactly once when clicking 重试 with the prop provided', async () => {
    const items = makeItems();
    const onClose = vi.fn();
    const onRetry = vi.fn();

    render(Lightbox, { props: { items, index: 0, onClose, onRetry } });

    const img = screen.getByAltText('a.png') as HTMLImageElement;
    await fireEvent.error(img);
    await screen.findByRole('alert');

    await fireEvent.click(screen.getByRole('button', { name: /重试/ }));

    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('does not invoke onRetry on initial render or while the image is loading', () => {
    const items = makeItems();
    const onClose = vi.fn();
    const onRetry = vi.fn();

    render(Lightbox, { props: { items, index: 0, onClose, onRetry } });

    expect(onRetry).not.toHaveBeenCalled();
  });

  it('does not invoke onRetry when the image loads successfully (no failed state)', async () => {
    const items = makeItems();
    const onClose = vi.fn();
    const onRetry = vi.fn();

    render(Lightbox, { props: { items, index: 0, onClose, onRetry } });

    const img = screen.getByAltText('a.png') as HTMLImageElement;
    await fireEvent.load(img);

    // No failure → no retry button → no callback.
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('button', { name: /重试/ })).toBeNull();
    expect(onRetry).not.toHaveBeenCalled();
  });
});

/**
 * Lightbox — reloadImage state machine (P2-4 regression guard)
 *
 * Pin the original load/error transitions. The P2-4 wiring only changed the
 * failed-overlay retry button — these tests guarantee that the onload/onerror
 * state transitions themselves were not broken in the process.
 */
describe('Lightbox — reloadImage state machine (regression)', () => {
  it('onload sets imgLoading=false and imgFailed=false (visible img, no spinner, no alert)', async () => {
    const items = makeItems();
    const onClose = vi.fn();
    render(Lightbox, { props: { items, index: 0, onClose } });

    const img = screen.getByAltText('a.png') as HTMLImageElement;
    // Pre-load: spinner present, no alert.
    expect(document.querySelector('.animate-spin')).not.toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();

    await fireEvent.load(img);

    await waitFor(() => {
      expect(document.querySelector('.animate-spin')).toBeNull();
      expect(screen.queryByRole('alert')).toBeNull();
    });
    // Final state: img is opaque (opacity-100) — i.e. NOT loading.
    expect(img.className).toContain('opacity-100');
  });

  it('onerror sets imgFailed=true (alert with 加载失败 + 重试 button)', async () => {
    const items = makeItems();
    const onClose = vi.fn();
    render(Lightbox, { props: { items, index: 0, onClose } });

    const img = screen.getByAltText('a.png') as HTMLImageElement;
    await fireEvent.error(img);

    const alert = await screen.findByRole('alert');
    expect(alert).not.toBeNull();
    expect(alert.textContent).toContain('加载失败');
    // Retry button is rendered alongside.
    expect(screen.getByRole('button', { name: /重试/ })).toBeTruthy();
  });

  it('after error → retry → load, the state returns to success (spinner gone, no alert)', async () => {
    const items = makeItems();
    const onClose = vi.fn();
    render(Lightbox, { props: { items, index: 0, onClose } });

    const img = screen.getByAltText('a.png') as HTMLImageElement;
    await fireEvent.error(img);
    await screen.findByRole('alert');

    // Click retry. The src rewrites to ?t=<now>; the same <img> element
    // fires a synthetic load event when the browser actually fetches the
    // new URL. In happy-dom this doesn't happen automatically, so we drive
    // the load manually on the same node after the src has been updated.
    await fireEvent.click(screen.getByRole('button', { name: /重试/ }));
    // The src now carries a cache-bust query string.
    expect(img.getAttribute('src') ?? '').toMatch(/\?t=/);

    await fireEvent.load(img);
    await waitFor(() => {
      expect(screen.queryByRole('alert')).toBeNull();
    });
    expect(img.className).toContain('opacity-100');
  });
});

describe('Lightbox — footer hint (P1-5)', () => {
  it('renders the simplified footer hint with 滚轮缩放', () => {
    const items = makeItems();
    const onClose = vi.fn();
    render(Lightbox, { props: { items, index: 0, onClose } });

    // The footer is a div containing the hint text. Find it by text.
    const hintEl = screen.getByText((content) => content.includes('滚轮缩放'));
    expect(hintEl).toBeTruthy();
  });

  it('the footer no longer contains the +/- 缩放 wording', () => {
    const items = makeItems();
    const onClose = vi.fn();
    render(Lightbox, { props: { items, index: 0, onClose } });

    const hintEl = screen.getByText((content) => content.includes('滚轮缩放'));
    expect(hintEl.textContent).not.toContain('+/-');
    expect(hintEl.textContent).not.toContain('±');
  });

  it('the footer hint is rendered without `hidden sm:inline` (visible on all viewports)', () => {
    const items = makeItems();
    const onClose = vi.fn();
    render(Lightbox, { props: { items, index: 0, onClose } });

    const hintEl = screen.getByText((content) => content.includes('滚轮缩放')) as HTMLElement;
    expect(hintEl.className).not.toContain('hidden sm:inline');
  });
});

describe('Lightbox — image fade-in (P1-5)', () => {
  function getImg(): HTMLImageElement {
    return screen.getByAltText('a.png') as HTMLImageElement;
  }

  it('img starts with opacity-0 while loading', () => {
    const items = makeItems();
    const onClose = vi.fn();
    render(Lightbox, { props: { items, index: 0, onClose } });

    const img = getImg();
    expect(img.className).toContain('opacity-0');
    expect(img.className).toContain('transition-opacity');
  });

  it('img switches to opacity-100 after load', async () => {
    const items = makeItems();
    const onClose = vi.fn();
    render(Lightbox, { props: { items, index: 0, onClose } });

    await fireEvent.load(getImg());
    await waitFor(() => {
      expect(getImg().className).toContain('opacity-100');
    });
  });
});

describe('Lightbox — reduced-motion (P1-5)', () => {
  it('the zoom bubble carries motion-reduce:transition-none', async () => {
    const items = makeItems();
    const onClose = vi.fn();
    render(Lightbox, { props: { items, index: 0, onClose } });

    await fireEvent.click(screen.getByRole('button', { name: '放大' }));

    const bubble = document.querySelector('[role="status"][aria-live="polite"]') as HTMLElement | null;
    expect(bubble).not.toBeNull();
    expect(bubble!.className).toContain('motion-reduce:transition-none');
  });
});

// SKIPPED: mountedUrl guard test. The component guards `onImgLoad`/`onImgError`
// with `if (mountedUrl !== imgSrc) return;` — testing the race between a stale
// load event and a freshly-mounted src requires controlling microtask ordering
// around $effect, which is brittle under happy-dom. Marking as a known gap
// rather than a flaky assertion.
