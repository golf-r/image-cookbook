// @vitest-environment happy-dom
//
// Unit tests for frontend/src/lib/components/Hero.svelte
//
// Scope:
// - Basic render in both modes (single, batch): h1, chip cloud, mode tablist.
// - onchip / onmodechange event dispatch with the documented payload shape.
// - Default vs custom `chips` props (including empty array).
// - Accessibility: roles, aria-selected, focus-visible ring classes on chip
//   / tab buttons.
// - Edge cases: missing callbacks don't throw, no console errors at mount.
//
// Notes:
// - lucide-svelte icons are rendered as <svg> elements. They aren't
//   asserted on directly — we drive the tests through getByRole /
//   getByText so that the choice of icon library stays a private detail.
// - The hero now only renders a single column (title + chip cloud + mode
//   tabs). The previous right column (visual-anchor gallery, provider
//   chips, stats strip) was removed — see git log for the cleanup commit.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/svelte';

import Hero from '../../src/lib/components/Hero.svelte';
import { t, setLocale } from '../../src/lib/i18n/strings.svelte';
import { setGallery } from '../../src/lib/stores/gallery.svelte';

beforeEach(() => {
  // The i18n store is module-level; reset to the project default so tests
  // are independent of any earlier test that may have toggled locale.
  setLocale('zh-CN');
  setGallery({ images: [], summary: '' });
});

afterEach(() => {
  cleanup();
});

function renderHero(props: Record<string, unknown> = {}) {
  return render(Hero, {
    props: {
      mode: 'single',
      ...props,
    },
  });
}

// ---------------------------------------------------------------------------
// 1. Basic render — defaults
// ---------------------------------------------------------------------------

describe('Hero — basic render', () => {
  it('renders 5 chip buttons when no chips prop is passed', () => {
    renderHero();

    // 5 chip buttons, each with an aria-label of the form "<chip name>：<sample>".
    // We assert via the button name pattern.
    const portraitBtn = screen.getByRole('button', { name: /^人像：/ });
    const sceneBtn = screen.getByRole('button', { name: /^场景：/ });
    const productBtn = screen.getByRole('button', { name: /^商品：/ });
    const styleBtn = screen.getByRole('button', { name: /^风格：/ });
    const abstractBtn = screen.getByRole('button', { name: /^抽象：/ });

    expect(portraitBtn).toBeTruthy();
    expect(sceneBtn).toBeTruthy();
    expect(productBtn).toBeTruthy();
    expect(styleBtn).toBeTruthy();
    expect(abstractBtn).toBeTruthy();
  });

  it('renders the tablist with single tab selected by default', () => {
    renderHero({ mode: 'single' });

    const tablist = screen.getByRole('tablist', { name: '生成模式' });
    expect(tablist).toBeTruthy();

    const singleTab = screen.getByRole('tab', { name: '单图' });
    const batchTab = screen.getByRole('tab', { name: '批量' });

    expect(singleTab.getAttribute('aria-selected')).toBe('true');
    expect(batchTab.getAttribute('aria-selected')).toBe('false');
  });

  it('selects the batch tab and switches the title to batch.titleA when mode="batch"', () => {
    renderHero({ mode: 'batch' });

    const singleTab = screen.getByRole('tab', { name: '单图' });
    const batchTab = screen.getByRole('tab', { name: '批量' });

    expect(batchTab.getAttribute('aria-selected')).toBe('true');
    expect(singleTab.getAttribute('aria-selected')).toBe('false');

    // The h1 in batch mode shows hero.batch.titleA (not hero.titleA).
    const batchTitle = t('hero.batch.titleA');
    const singleTitle = t('hero.titleA');
    expect(batchTitle).toBeTruthy();
    expect(batchTitle).not.toBe(singleTitle);

    const h1 = screen.getByRole('heading', { level: 1 });
    expect(h1.textContent).toContain(batchTitle);
  });
});

// ---------------------------------------------------------------------------
// 2. Events — onchip / onmodechange payloads
// ---------------------------------------------------------------------------

describe('Hero — events', () => {
  it('fires onchip with { key, sample } when a chip button is clicked', async () => {
    const onchip = vi.fn();
    renderHero({ onchip });

    await fireEvent.click(screen.getByRole('button', { name: /^人像：/ }));

    expect(onchip).toHaveBeenCalledTimes(1);
    expect(onchip).toHaveBeenCalledWith(
      expect.objectContaining({
        key: 'portrait',
        sample: expect.stringMatching(/portrait/i),
      }),
    );
  });

  it('fires onmodechange with { mode: "batch" } when the batch tab is clicked', async () => {
    const onmodechange = vi.fn();
    renderHero({ mode: 'single', onmodechange });

    await fireEvent.click(screen.getByRole('tab', { name: '批量' }));

    expect(onmodechange).toHaveBeenCalledTimes(1);
    expect(onmodechange).toHaveBeenCalledWith({ mode: 'batch' });
  });

  it('does NOT fire onmodechange when the already-active tab is clicked', async () => {
    const onmodechange = vi.fn();
    renderHero({ mode: 'single', onmodechange });
    await fireEvent.click(screen.getByRole('tab', { name: '单图' }));

    // Hero short-circuits when the click target === current mode.
    expect(onmodechange).not.toHaveBeenCalled();
  });

  it('each of the 5 default chip keys dispatches the correct key in onchip', async () => {
    const cases: Array<{ name: RegExp; expectedKey: 'portrait' | 'scene' | 'product' | 'style' | 'abstract' }> = [
      { name: /^人像：/, expectedKey: 'portrait' },
      { name: /^场景：/, expectedKey: 'scene' },
      { name: /^商品：/, expectedKey: 'product' },
      { name: /^风格：/, expectedKey: 'style' },
      { name: /^抽象：/, expectedKey: 'abstract' },
    ];

    for (const c of cases) {
      const onchip = vi.fn();
      const { unmount } = renderHero({ onchip });
      await fireEvent.click(screen.getByRole('button', { name: c.name }));
      expect(onchip).toHaveBeenCalledWith(
        expect.objectContaining({ key: c.expectedKey }),
      );
      unmount();
    }
  });
});

// ---------------------------------------------------------------------------
// 3. props — chips override and empty-array edge case
// ---------------------------------------------------------------------------

describe('Hero — chips prop', () => {
  it('uses the provided chips array instead of the defaults', async () => {
    const onchip = vi.fn();
    // Custom chip set with just one entry, identifiable by sample text.
    const { Camera } = await import('lucide-svelte');
    renderHero({
      chips: [
        { key: 'portrait', icon: Camera, sample: 'a custom sample text for the override case' },
      ],
      onchip,
    });

    // Only one chip button — the defaults are NOT rendered.
    const btns = screen.getAllByRole('button', { name: /^人像：/ });
    expect(btns).toHaveLength(1);

    await fireEvent.click(btns[0]);
    expect(onchip).toHaveBeenCalledWith({
      key: 'portrait',
      sample: 'a custom sample text for the override case',
    });
  });

  it('falls back to default chips when chips is an empty array (empty ≠ "no chips")', () => {
    // The component uses `chipsProp && chipsProp.length > 0 ? chipsProp : defaultChips`,
    // so an empty array is treated the same as `undefined` and the defaults
    // are rendered. Pin that behaviour here so the override semantics stay
    // explicit (callers wanting to hide chips must pass a non-empty array
    // or set a flag — not []).
    const { container } = renderHero({ chips: [] });

    // The 5 default chip buttons are still rendered.
    const chipButtons = container.querySelectorAll('[data-testid="hero-chip-cloud"] button');
    expect(chipButtons).toHaveLength(5);
    expect(screen.getByRole('button', { name: /^人像：/ })).toBeTruthy();
  });

  it('renders only the provided chip when chips has a single entry', async () => {
    const { Camera } = await import('lucide-svelte');
    const { container } = renderHero({
      chips: [
        // `icon` is required by the type; lucide-svelte's Camera is fine in
        // happy-dom (it just renders an inline SVG).
        { key: 'portrait', icon: Camera, sample: 'only one chip' },
      ],
    });

    const chipButtons = container.querySelectorAll('[data-testid="hero-chip-cloud"] button');
    expect(chipButtons).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------
// 4. Accessibility / semantics
// ---------------------------------------------------------------------------

describe('Hero — accessibility', () => {
  it('renders exactly one <h1>', () => {
    const { container } = renderHero();
    expect(container.querySelectorAll('h1')).toHaveLength(1);
    // And the h1 is reachable by role.
    expect(screen.getByRole('heading', { level: 1 })).toBeTruthy();
  });

  it('chip buttons are real <button type="button"> elements', () => {
    const { container } = renderHero();
    const chipBtn = screen.getByRole('button', { name: /^人像：/ }) as HTMLButtonElement;
    expect(chipBtn.tagName).toBe('BUTTON');
    expect(chipBtn.type).toBe('button');
    // Sanity: focus-visible ring utility class is on the element.
    expect(chipBtn.className).toMatch(/focus(-visible)?:/);
  });

  it('chip aria-label includes both the chip name and the truncated sample', () => {
    renderHero();
    const chipBtn = screen.getByRole('button', { name: /^人像：/ }) as HTMLButtonElement;
    const label = chipBtn.getAttribute('aria-label') ?? '';
    expect(label.startsWith(`${t('hero.chip.portrait')}：`)).toBe(true);
    // The sample is at least partially present (we don't assert full text
    // because long samples are truncated to 60 chars + ellipsis).
    expect(label.length).toBeGreaterThan(t('hero.chip.portrait').length + 1);
  });

  it('tablist uses role="tablist" and tabs use role="tab" with aria-selected', () => {
    renderHero({ mode: 'single' });

    const tablist = screen.getByRole('tablist', { name: '生成模式' });
    expect(tablist.getAttribute('role')).toBe('tablist');

    const tabs = screen.getAllByRole('tab');
    expect(tabs).toHaveLength(2);
    for (const tab of tabs) {
      expect(tab.getAttribute('aria-selected')).toMatch(/^(true|false)$/);
    }
  });

  it('tabs have focus-visible ring classes for keyboard navigation', () => {
    renderHero({ mode: 'single' });
    const batchTab = screen.getByRole('tab', { name: '批量' }) as HTMLButtonElement;
    expect(batchTab.className).toMatch(/focus-visible:/);
  });
});

// ---------------------------------------------------------------------------
// 5. Edge cases — defensive behaviour
// ---------------------------------------------------------------------------

describe('Hero — edge cases', () => {
  it('does not throw when onchip is omitted and a chip is clicked', async () => {
    renderHero(); // no onchip
    const btn = screen.getByRole('button', { name: /^人像：/ });
    await expect(fireEvent.click(btn)).resolves.not.toThrow();
  });

  it('does not throw when onmodechange is omitted and a tab is clicked', async () => {
    renderHero(); // no onmodechange
    const batchTab = screen.getByRole('tab', { name: '批量' });
    await expect(fireEvent.click(batchTab)).resolves.not.toThrow();
  });

  it('mounts cleanly under happy-dom with no console errors', () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      renderHero({ mode: 'single' });
      // Filter out anything noisy from the test framework; we only care
      // about errors raised BY the component itself.
      const componentErrors = errSpy.mock.calls.filter((call) => {
        const msg = call.map((c) => String(c)).join(' ');
        // React-Testing-Library's "not wrapped in act()" is framework noise
        // — that's not a Hero bug. Anything else is a real failure.
        return !/wrapped in (an )?act\(/i.test(msg);
      });
      expect(componentErrors).toEqual([]);
    } finally {
      errSpy.mockRestore();
    }
  });

  it('mounts cleanly under happy-dom in batch mode', () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      renderHero({ mode: 'batch' });
      const componentErrors = errSpy.mock.calls.filter((call) => {
        const msg = call.map((c) => String(c)).join(' ');
        return !/wrapped in (an )?act\(/i.test(msg);
      });
      expect(componentErrors).toEqual([]);
    } finally {
      errSpy.mockRestore();
    }
  });
});

// ---------------------------------------------------------------------------
// 6. A. Hairline divider — showDivider prop, narrow-screen behavior
// ---------------------------------------------------------------------------

describe('Hero — A. hairline divider', () => {
  it('renders the top hairline by default (showDivider defaults to true)', () => {
    const { container } = renderHero();
    // The divider is the first decorative <div aria-hidden="true"> child of
    // the <header>. We narrow the query so we don't accidentally pick up the
    // eyebrow <span>s further down.
    const header = container.querySelector('header');
    expect(header).toBeTruthy();
    const dividers = header!.querySelectorAll(':scope > div[aria-hidden="true"]');
    expect(dividers.length).toBeGreaterThan(0);
    const hairline = dividers[0] as HTMLElement;
    expect(hairline.className).toMatch(/border-t/);
    expect(hairline.className).toMatch(/border-zinc-200\/40/);
    // Narrow-screen rule: hidden on mobile, visible from sm and up.
    expect(hairline.className).toMatch(/hidden/);
    expect(hairline.className).toMatch(/sm:block/);
  });

  it('does NOT render the hairline when showDivider={false}', () => {
    const { container } = renderHero({ showDivider: false });
    const header = container.querySelector('header');
    expect(header).toBeTruthy();
    const dividers = header!.querySelectorAll(':scope > div[aria-hidden="true"]');
    expect(dividers).toHaveLength(0);
  });

  it('the hairline is decorative (aria-hidden="true")', () => {
    const { container } = renderHero();
    const hairline = container.querySelector('header > div[aria-hidden="true"]');
    expect(hairline).toBeTruthy();
    expect(hairline!.getAttribute('aria-hidden')).toBe('true');
  });
});

// ---------------------------------------------------------------------------
// 7. B. Title — sizing classes and per-mode text
// ---------------------------------------------------------------------------

describe('Hero — B. title sizing & per-mode text', () => {
  it('single-mode h1 contains both titleA and titleB', () => {
    const { container } = renderHero({ mode: 'single' });
    const h1 = container.querySelector('h1') as HTMLElement;
    expect(h1).toBeTruthy();
    expect(h1.textContent).toContain(t('hero.titleA'));
    expect(h1.textContent).toContain(t('hero.titleB'));
  });

  it('batch-mode h1 contains only batch.titleA', () => {
    const { container } = renderHero({ mode: 'batch' });
    const h1 = container.querySelector('h1') as HTMLElement;
    expect(h1.textContent).toContain(t('hero.batch.titleA'));
    // In batch mode, the single-mode strings should NOT appear as a heading.
    expect(h1.textContent).not.toContain(t('hero.titleB'));
  });

  it('h1 class includes the editorial-quiet sizing tokens (34/40px, weight, tracking)', () => {
    const { container } = renderHero({ mode: 'single' });
    const h1 = container.querySelector('h1') as HTMLElement;
    expect(h1.className).toMatch(/text-\[34px\]/);
    expect(h1.className).toMatch(/md:text-\[40px\]/);
    expect(h1.className).toMatch(/font-semibold/);
    expect(h1.className).toMatch(/tracking-\[-0\.025em\]/);
    expect(h1.className).toMatch(/leading-\[1\.05\]/);
  });

  it('h1 class also carries the editorial-quiet sizing tokens in batch mode', () => {
    const { container } = renderHero({ mode: 'batch' });
    const h1 = container.querySelector('h1') as HTMLElement;
    expect(h1.className).toMatch(/text-\[34px\]/);
    expect(h1.className).toMatch(/md:text-\[40px\]/);
  });
});

// ---------------------------------------------------------------------------
// 8. C. Subhead — class and per-mode text
// ---------------------------------------------------------------------------

describe('Hero — C. subhead', () => {
  it('single-mode subhead uses hero.sub', () => {
    const { container } = renderHero({ mode: 'single' });
    const h1 = container.querySelector('h1') as HTMLElement;
    // Subhead is the <p> directly under the <h1>'s parent <div>.
    const p = h1.parentElement?.querySelector('p') as HTMLElement;
    expect(p).toBeTruthy();
    expect(p.textContent?.trim()).toBe(t('hero.sub'));
  });

  it('batch-mode subhead uses hero.batch.sub', () => {
    const { container } = renderHero({ mode: 'batch' });
    const h1 = container.querySelector('h1') as HTMLElement;
    const p = h1.parentElement?.querySelector('p') as HTMLElement;
    expect(p.textContent?.trim()).toBe(t('hero.batch.sub'));
  });

  it('subhead class includes text-md and the 42ch column constraint', () => {
    const { container } = renderHero({ mode: 'single' });
    const h1 = container.querySelector('h1') as HTMLElement;
    const p = h1.parentElement?.querySelector('p') as HTMLElement;
    expect(p.className).toMatch(/text-md/);
    expect(p.className).toMatch(/max-w-\[42ch\]/);
  });
});

// ---------------------------------------------------------------------------
// 9. D. Eyebrow / quick-start label — prop, fallback, i18n, a11y
// ---------------------------------------------------------------------------

describe('Hero — D. quick-start label', () => {
  it('falls back to t("hero.quickStart") when no prop is passed', () => {
    const { container } = renderHero();
    // Two eyebrow spans (desktop + mobile), both aria-hidden.
    const eyebrows = container.querySelectorAll('span[aria-hidden="true"]');
    expect(eyebrows.length).toBeGreaterThanOrEqual(2);
    const labels = Array.from(eyebrows).map((el) => el.textContent?.trim());
    // Both should contain the zh-CN fallback string.
    expect(labels).toContain(t('hero.quickStart'));
  });

  it('uses the prop value when quickStartLabel is provided', () => {
    const { container } = renderHero({ quickStartLabel: 'CUSTOM LABEL' });
    const eyebrows = container.querySelectorAll('span[aria-hidden="true"]');
    const labels = Array.from(eyebrows).map((el) => el.textContent?.trim());
    // Both desktop + mobile labels should reflect the override.
    expect(labels.filter((l) => l === 'CUSTOM LABEL').length).toBe(2);
  });

  it('renders both a desktop-only and a mobile-only eyebrow span', () => {
    const { container } = renderHero();
    const eyebrows = Array.from(
      container.querySelectorAll('span[aria-hidden="true"]'),
    ) as HTMLElement[];
    // One must be hidden on mobile (visible from md+): `hidden md:inline-block`.
    // One must be visible on mobile and hidden from md+ (md:hidden block).
    const desktopOnly = eyebrows.find((el) => /hidden\s+md:inline-block/.test(el.className));
    const mobileOnly = eyebrows.find((el) => /md:hidden\s+block/.test(el.className));
    expect(desktopOnly).toBeTruthy();
    expect(mobileOnly).toBeTruthy();
  });

  it('eyebrow class includes the editorial-quiet typographic tokens', () => {
    const { container } = renderHero();
    const eyebrows = Array.from(
      container.querySelectorAll('span[aria-hidden="true"]'),
    ) as HTMLElement[];
    for (const el of eyebrows) {
      expect(el.className).toMatch(/text-2xs/);
      expect(el.className).toMatch(/uppercase/);
      expect(el.className).toMatch(/tracking-\[0\.12em\]/);
    }
  });

  it('eyebrow is decorative (aria-hidden="true")', () => {
    const { container } = renderHero();
    const eyebrows = container.querySelectorAll('span[aria-hidden="true"]');
    expect(eyebrows.length).toBeGreaterThan(0);
    for (const el of Array.from(eyebrows)) {
      expect(el.getAttribute('aria-hidden')).toBe('true');
    }
  });

  it('label follows the active locale (setLocale("en-US") → "Quick start")', () => {
    setLocale('en-US');
    const { container } = renderHero();
    const eyebrows = Array.from(
      container.querySelectorAll('span[aria-hidden="true"]'),
    ) as HTMLElement[];
    const labels = eyebrows.map((el) => el.textContent?.trim());
    // At least one eyebrow should now read the en-US copy.
    expect(labels).toContain('Quick start');
  });
});

// ---------------------------------------------------------------------------
// 10. E. Chip hairline border — no bg-white, hover:bg-zinc-50
// ---------------------------------------------------------------------------

describe('Hero — E. chip hairline border', () => {
  it('chip buttons have the hairline border (zinc-200/70) and do NOT carry bg-white', () => {
    renderHero();
    const chipBtn = screen.getByRole('button', { name: /^人像：/ }) as HTMLButtonElement;
    expect(chipBtn.className).toMatch(/border-zinc-200\/70/);
    // bg-white is the design-language marker for the OLD glassy chip; the
    // editorial-quiet chip must not carry it.
    expect(chipBtn.className).not.toMatch(/bg-white/);
  });

  it('chip buttons carry the quiet hover fill (hover:bg-zinc-50)', () => {
    renderHero();
    const chipBtn = screen.getByRole('button', { name: /^人像：/ }) as HTMLButtonElement;
    expect(chipBtn.className).toMatch(/hover:bg-zinc-50/);
  });

  it('all 5 default chips are hairline-bordered (no white background)', () => {
    const { container } = renderHero();
    const chipButtons = container.querySelectorAll(
      '[data-testid="hero-chip-cloud"] button',
    ) as NodeListOf<HTMLButtonElement>;
    expect(chipButtons).toHaveLength(5);
    for (const btn of Array.from(chipButtons)) {
      expect(btn.className).toMatch(/border-zinc-200\/70/);
      expect(btn.className).not.toMatch(/bg-white/);
    }
  });
});

// ---------------------------------------------------------------------------
// 11. F. Mode tab layout — desktop row vs mobile stack, selected state
// ---------------------------------------------------------------------------

describe('Hero — F. mode tab layout & selected state', () => {
  it('row 1 wrapper is laid out as a single row on md+ and stacks on mobile', () => {
    const { container } = renderHero();
    // The first .md:flex wrapper holds label + chip cloud.
    const rowWrapper = container.querySelector('.md\\:flex.md\\:items-center') as HTMLElement;
    expect(rowWrapper).toBeTruthy();
    expect(rowWrapper.className).toMatch(/md:flex/);
    expect(rowWrapper.className).toMatch(/md:items-center/);
    expect(rowWrapper.className).toMatch(/md:justify-between/);
  });

  it('mode tablist wrapper sits on its own line on mobile (mt-3) and zero-offset on md+', () => {
    const { container } = renderHero();
    // The mt-3 / md:mt-0 wrapper that holds the tablist.
    const tabRow = container.querySelector('.mt-3.md\\:mt-0') as HTMLElement;
    expect(tabRow).toBeTruthy();
    expect(tabRow.className).toMatch(/mt-3/);
    expect(tabRow.className).toMatch(/md:mt-0/);
  });

  it('selected tab does NOT carry the shadow-sm utility (editorial-quiet: no shadow)', () => {
    renderHero({ mode: 'single' });
    const selected = screen.getByRole('tab', { name: '单图' }) as HTMLButtonElement;
    expect(selected.getAttribute('aria-selected')).toBe('true');
    // The whole point of design plan A: no shadow on the active state.
    expect(selected.className).not.toMatch(/shadow-sm/);
    expect(selected.className).not.toMatch(/shadow-/);
  });

  it('selected tab carries the quiet selected styling (white/dark surface + hairline border)', () => {
    renderHero({ mode: 'single' });
    const selected = screen.getByRole('tab', { name: '单图' }) as HTMLButtonElement;
    expect(selected.className).toMatch(/border-zinc-200/);
    expect(selected.className).toMatch(/dark:border-zinc-800/);
    expect(selected.className).toMatch(/bg-white/);
    expect(selected.className).toMatch(/dark:bg-zinc-950/);
  });

  it('unselected tab does NOT carry the white/dark surface styling', () => {
    renderHero({ mode: 'single' });
    const unselected = screen.getByRole('tab', { name: '批量' }) as HTMLButtonElement;
    expect(unselected.getAttribute('aria-selected')).toBe('false');
    // Unselected tabs have border-transparent, not the white surface.
    expect(unselected.className).not.toMatch(/bg-white/);
    expect(unselected.className).not.toMatch(/dark:bg-zinc-950/);
  });
});

// ---------------------------------------------------------------------------
// 12. G. onviewall — removed; runtime must not crash on an unknown prop
// ---------------------------------------------------------------------------

describe('Hero — G. onviewall prop is removed', () => {
  it('does not throw when an unknown onviewall prop is passed at runtime', () => {
    // TypeScript would flag this at compile time, but the runtime should
    // gracefully accept (and ignore) any extra prop. Svelte 5 silently drops
    // unknown $$props values when they don't match a declared `Props` field.
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const onviewall = vi.fn();
      expect(() =>
      render(Hero, {
        props: {
          mode: 'single',
          // @ts-expect-error - we deliberately pass a removed prop to verify
          // the component doesn't crash at runtime. The type system already
          // rejects this; we just want to pin the runtime contract.
          onviewall,
        },
      }),
    ).not.toThrow();
      // Filter framework noise (act() warnings).
      const real = errSpy.mock.calls.filter((call) => {
        const msg = call.map((c) => String(c)).join(' ');
        return !/wrapped in (an )?act\(/i.test(msg);
      });
      expect(real).toEqual([]);
    } finally {
      errSpy.mockRestore();
    }
  });
});

// ---------------------------------------------------------------------------
// 13. H. Visual regression — no gradient / shadow / animation in the hero
// ---------------------------------------------------------------------------

describe('Hero — H. no gradient / shadow / animation', () => {
  it('h1 has no gradient / text-gradient / animation utility classes', () => {
    const { container } = renderHero({ mode: 'single' });
    const h1 = container.querySelector('h1') as HTMLElement;
    expect(h1.className).not.toMatch(/bg-gradient/);
    expect(h1.className).not.toMatch(/text-gradient/);
    expect(h1.className).not.toMatch(/from-/);
    expect(h1.className).not.toMatch(/via-/);
    expect(h1.className).not.toMatch(/\sto-/);
    expect(h1.className).not.toMatch(/animate-/);
    expect(h1.className).not.toMatch(/shadow-/);
  });

  it('chip cloud has no gradient / shadow / float animation classes', () => {
    const { container } = renderHero();
    const cloud = container.querySelector('[data-testid="hero-chip-cloud"]') as HTMLElement;
    expect(cloud.className).not.toMatch(/bg-gradient/);
    expect(cloud.className).not.toMatch(/from-/);
    expect(cloud.className).not.toMatch(/shadow-/);
    expect(cloud.className).not.toMatch(/animate-/);
  });

  it('mode tablist has no gradient / shadow classes', () => {
    const { container } = renderHero();
    const tablist = screen.getByRole('tablist', { name: '生成模式' });
    expect(tablist.className).not.toMatch(/bg-gradient/);
    expect(tablist.className).not.toMatch(/from-/);
    expect(tablist.className).not.toMatch(/shadow-/);
    expect(tablist.className).not.toMatch(/shadow-sm/);
    expect(tablist.className).not.toMatch(/shadow-md/);
  });

  it('chip buttons individually do not carry gradient / shadow / animation', () => {
    const { container } = renderHero();
    const chips = container.querySelectorAll(
      '[data-testid="hero-chip-cloud"] button',
    ) as NodeListOf<HTMLButtonElement>;
    for (const btn of Array.from(chips)) {
      expect(btn.className).not.toMatch(/bg-gradient/);
      expect(btn.className).not.toMatch(/from-/);
      expect(btn.className).not.toMatch(/shadow-/);
      expect(btn.className).not.toMatch(/animate-/);
    }
  });
});