// @vitest-environment happy-dom
//
// Unit tests for frontend/src/lib/components/ThemeToggle.svelte

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/svelte';

import ThemeToggle from '../../src/lib/components/ThemeToggle.svelte';
import { settings, resetSettings } from '../../src/lib/stores/settings.svelte';

// --- matchMedia stub ---------------------------------------------------------
//
// Each test installs its own mql whose `matches` is configurable, with a Set of
// listeners we can drive externally to simulate OS theme changes.

interface MqlStub {
  matches: boolean;
  media: string;
  listeners: Set<(e: MediaQueryListEvent) => void>;
  addEventListener: (t: string, cb: (e: MediaQueryListEvent) => void) => void;
  removeEventListener: (t: string, cb: (e: MediaQueryListEvent) => void) => void;
  addListener: (cb: any) => void;
  removeListener: (cb: any) => void;
  dispatchEvent: () => boolean;
  onchange: null;
}

function installMatchMedia(initialMatches: boolean): MqlStub {
  const listeners = new Set<(e: MediaQueryListEvent) => void>();
  const mql: MqlStub = {
    matches: initialMatches,
    media: '(prefers-color-scheme: dark)',
    listeners,
    addEventListener: (_t, cb) => {
      listeners.add(cb);
    },
    removeEventListener: (_t, cb) => {
      listeners.delete(cb);
    },
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: () => true,
    onchange: null,
  };
  (window as any).matchMedia = vi.fn().mockReturnValue(mql);
  return mql;
}

beforeEach(() => {
  resetSettings();
  document.documentElement.classList.remove('dark');
});

afterEach(() => {
  cleanup();
  document.documentElement.classList.remove('dark');
});

describe('ThemeToggle — three-state toggle', () => {
  it('renders all three theme buttons with stable aria-labels', () => {
    installMatchMedia(false);
    render(ThemeToggle);

    expect(screen.getByRole('button', { name: 'theme-auto' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'theme-light' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'theme-dark' })).toBeTruthy();
  });

  it('clicking light then dark switches settings.theme accordingly', async () => {
    installMatchMedia(false);
    render(ThemeToggle);

    expect(settings.theme).toBe('auto');

    await fireEvent.click(screen.getByRole('button', { name: 'theme-light' }));
    expect(settings.theme).toBe('light');

    await fireEvent.click(screen.getByRole('button', { name: 'theme-dark' }));
    expect(settings.theme).toBe('dark');

    await fireEvent.click(screen.getByRole('button', { name: 'theme-auto' }));
    expect(settings.theme).toBe('auto');
  });
});

describe('ThemeToggle — keyboard navigation (R4)', () => {
  // ←/→ should cycle through ['auto', 'light', 'dark']. The handler is bound
  // on the role="group" wrapper, so we dispatch the key on that element.
  function getGroup(): HTMLElement {
    const g = document.querySelector('[role="group"][aria-label="主题"]') as HTMLElement | null;
    if (!g) throw new Error('theme-toggle group not found');
    return g;
  }

  it('ArrowRight cycles theme auto → light → dark → auto', async () => {
    installMatchMedia(false);
    render(ThemeToggle);
    const group = getGroup();

    expect(settings.theme).toBe('auto');

    await fireEvent.keyDown(group, { key: 'ArrowRight' });
    expect(settings.theme).toBe('light');

    await fireEvent.keyDown(group, { key: 'ArrowRight' });
    expect(settings.theme).toBe('dark');

    await fireEvent.keyDown(group, { key: 'ArrowRight' });
    expect(settings.theme).toBe('auto');
  });

  it('ArrowLeft cycles theme auto → dark → light → auto (reverse)', async () => {
    installMatchMedia(false);
    render(ThemeToggle);
    const group = getGroup();

    expect(settings.theme).toBe('auto');

    await fireEvent.keyDown(group, { key: 'ArrowLeft' });
    expect(settings.theme).toBe('dark');

    await fireEvent.keyDown(group, { key: 'ArrowLeft' });
    expect(settings.theme).toBe('light');

    await fireEvent.keyDown(group, { key: 'ArrowLeft' });
    expect(settings.theme).toBe('auto');
  });

  it('aria-pressed reflects current theme on each button', async () => {
    installMatchMedia(false);
    render(ThemeToggle);

    const auto = screen.getByRole('button', { name: 'theme-auto' });
    const light = screen.getByRole('button', { name: 'theme-light' });
    const dark = screen.getByRole('button', { name: 'theme-dark' });

    // Initial: theme = 'auto'
    expect(auto.getAttribute('aria-pressed')).toBe('true');
    expect(light.getAttribute('aria-pressed')).toBe('false');
    expect(dark.getAttribute('aria-pressed')).toBe('false');

    await fireEvent.click(light);
    await waitFor(() => {
      expect(auto.getAttribute('aria-pressed')).toBe('false');
      expect(light.getAttribute('aria-pressed')).toBe('true');
      expect(dark.getAttribute('aria-pressed')).toBe('false');
    });

    await fireEvent.click(dark);
    await waitFor(() => {
      expect(auto.getAttribute('aria-pressed')).toBe('false');
      expect(light.getAttribute('aria-pressed')).toBe('false');
      expect(dark.getAttribute('aria-pressed')).toBe('true');
    });
  });
});

describe('ThemeToggle — auto + matchMedia integration', () => {
  it('with prefers-color-scheme: dark and theme=auto, html gets the .dark class', async () => {
    installMatchMedia(true);
    render(ThemeToggle);

    await waitFor(() => {
      expect(document.documentElement.classList.contains('dark')).toBe(true);
    });
  });

  it('switching from auto to light removes the .dark class', async () => {
    installMatchMedia(true);
    render(ThemeToggle);

    await waitFor(() => {
      expect(document.documentElement.classList.contains('dark')).toBe(true);
    });

    await fireEvent.click(screen.getByRole('button', { name: 'theme-light' }));
    await waitFor(() => {
      expect(document.documentElement.classList.contains('dark')).toBe(false);
    });
  });

  it('explicit dark adds .dark even when OS prefers light', async () => {
    installMatchMedia(false);
    render(ThemeToggle);

    // Sanity: auto + light OS → no dark class
    await waitFor(() => {
      expect(document.documentElement.classList.contains('dark')).toBe(false);
    });

    await fireEvent.click(screen.getByRole('button', { name: 'theme-dark' }));
    await waitFor(() => {
      expect(document.documentElement.classList.contains('dark')).toBe(true);
    });
  });

  it('in auto mode, OS-level change(matches=true) triggers a re-apply', async () => {
    const mql = installMatchMedia(false);
    render(ThemeToggle);

    // Initially light
    await waitFor(() => {
      expect(document.documentElement.classList.contains('dark')).toBe(false);
    });

    // Simulate OS flipping to dark — fire each registered listener with the
    // new MediaQueryListEvent-shaped payload.
    expect(mql.listeners.size).toBeGreaterThan(0);
    mql.matches = true;
    for (const cb of mql.listeners) {
      cb({ matches: true } as MediaQueryListEvent);
    }

    await waitFor(() => {
      expect(document.documentElement.classList.contains('dark')).toBe(true);
    });
  });

  it('switching from auto to light tears down the OS-change listener', async () => {
    const mql = installMatchMedia(true);
    render(ThemeToggle);

    // In auto, the listener is attached.
    await waitFor(() => {
      expect(mql.listeners.size).toBeGreaterThan(0);
    });

    // Switching to an explicit theme should run cleanup and remove the listener.
    await fireEvent.click(screen.getByRole('button', { name: 'theme-light' }));
    await waitFor(() => {
      expect(mql.listeners.size).toBe(0);
    });
  });
});
