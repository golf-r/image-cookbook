// @vitest-environment happy-dom
//
// Unit tests for the ModelDropdown component (combobox + listbox pattern).

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/svelte';

import ModelDropdown from '../../src/lib/components/ModelDropdown.svelte';
import { settings, resetSettings } from '../../src/lib/stores/settings.svelte';
import { setLocale } from '../../src/lib/i18n/strings.svelte';

beforeEach(() => {
  resetSettings();
  setLocale('zh-CN');
});

afterEach(() => {
  cleanup();
});

describe('ModelDropdown — trigger rendering', () => {
  it('renders the trigger with the current model label and combobox role', () => {
    render(ModelDropdown, { props: { value: settings.model, onChange: vi.fn() } });
    const trigger = screen.getByRole('combobox', { name: '模型' });
    expect(trigger).toBeTruthy();
    expect(trigger.getAttribute('aria-haspopup')).toBe('listbox');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(trigger.textContent).toContain('gpt-image-2');
  });

  it('falls back to the raw value + 自定义 chip for an unknown model id', () => {
    render(ModelDropdown, { props: { value: 'my-custom-deployment', onChange: vi.fn() } });
    const trigger = screen.getByRole('combobox', { name: '模型' });
    expect(trigger.textContent).toContain('my-custom-deployment');
    expect(trigger.textContent).toContain('自定义');
  });
});

describe('ModelDropdown — open / close behaviour', () => {
  it('clicking the trigger opens the listbox', async () => {
    render(ModelDropdown, { props: { value: settings.model, onChange: vi.fn() } });
    const trigger = screen.getByRole('combobox', { name: '模型' });
    await fireEvent.click(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('listbox', { name: '模型选项' })).toBeTruthy();
  });

  it('lists two preset options plus a custom-id escape row', async () => {
    render(ModelDropdown, { props: { value: settings.model, onChange: vi.fn() } });
    await fireEvent.click(screen.getByRole('combobox', { name: '模型' }));
    expect(screen.getByRole('option', { name: /gpt-image-2/ })).toBeTruthy();
    expect(screen.getByRole('option', { name: /MiniMax image/ })).toBeTruthy();
    expect(screen.getByRole('option', { name: /输入自定义模型 ID/ })).toBeTruthy();
  });

  it('clicking an option fires onChange and closes the popover', async () => {
    const onChange = vi.fn();
    render(ModelDropdown, { props: { value: settings.model, onChange } });
    await fireEvent.click(screen.getByRole('combobox', { name: '模型' }));
    await fireEvent.click(screen.getByRole('option', { name: /gpt-image-2/ }));
    expect(onChange).toHaveBeenCalledWith('gpt-image-2');
    expect(screen.queryByRole('listbox', { name: '模型选项' })).toBeNull();
    expect(screen.getByRole('combobox', { name: '模型' }).getAttribute('aria-expanded')).toBe('false');
  });

  it('Escape closes the popover', async () => {
    render(ModelDropdown, { props: { value: settings.model, onChange: vi.fn() } });
    const trigger = screen.getByRole('combobox', { name: '模型' });
    await fireEvent.click(trigger);
    expect(screen.getByRole('listbox', { name: '模型选项' })).toBeTruthy();
    await fireEvent.keyDown(trigger, { key: 'Escape' });
    expect(screen.queryByRole('listbox', { name: '模型选项' })).toBeNull();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });
});

describe('ModelDropdown — keyboard navigation', () => {
  it('typing "g" on the closed trigger commits gpt-image-2', async () => {
    const onChange = vi.fn();
    render(ModelDropdown, { props: { value: settings.model, onChange } });
    const trigger = screen.getByRole('combobox', { name: '模型' });
    await fireEvent.keyDown(trigger, { key: 'g' });
    expect(onChange).toHaveBeenCalledWith('gpt-image-2');
  });

  it('typing "m" on the closed trigger commits MiniMax image', async () => {
    const onChange = vi.fn();
    render(ModelDropdown, { props: { value: settings.model, onChange } });
    const trigger = screen.getByRole('combobox', { name: '模型' });
    await fireEvent.keyDown(trigger, { key: 'm' });
    expect(onChange).toHaveBeenCalledWith('MiniMax image');
  });

  it('ArrowDown on the closed trigger opens the listbox', async () => {
    render(ModelDropdown, { props: { value: settings.model, onChange: vi.fn() } });
    const trigger = screen.getByRole('combobox', { name: '模型' });
    await fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('listbox', { name: '模型选项' })).toBeTruthy();
  });
});

describe('ModelDropdown — disabled state', () => {
  it('does not open when disabled', async () => {
    render(ModelDropdown, { props: { value: settings.model, onChange: vi.fn(), disabled: true } });
    const trigger = screen.getByRole('combobox', { name: '模型' });
    await fireEvent.click(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('listbox', { name: '模型选项' })).toBeNull();
  });
});

// =============================================================================
// Toolbar variant — covers the new `variant="toolbar"` shape used by
// SinglePromptPanel's toolbar. The trigger sits next to the prompt textarea,
// so type-ahead is disabled and a "missingKey" amber dot is added when the
// active preset has no API key. When `onOpenSettings` is supplied, the popover
// gains a footer link that funnels back to SettingsDialog.
// =============================================================================

describe('ModelDropdown — toolbar variant: trigger visual + a11y', () => {
  it('preserves the combobox semantics (role/aria-label/aria-haspopup/aria-expanded) under variant="toolbar"', () => {
    render(ModelDropdown, {
      props: { value: settings.model, onChange: vi.fn(), variant: 'toolbar' },
    });
    const trigger = screen.getByRole('combobox', { name: '模型' });
    expect(trigger.getAttribute('aria-haspopup')).toBe('listbox');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(trigger.getAttribute('aria-controls')).toBe('model-dropdown-listbox');
  });

  it('renders the preset label and the chevron arrow, and no Settings2 icon, in the toolbar variant', () => {
    const { container } = render(ModelDropdown, {
      props: { value: settings.model, onChange: vi.fn(), variant: 'toolbar' },
    });
    const trigger = screen.getByRole('combobox', { name: '模型' });
    // Preset label is rendered (gpt-image-2 is the default in settings).
    expect(trigger.textContent).toContain('gpt-image-2');
    // Trailing chevron-down SVG (single polyline 6,9 12,15 18,9) is always there.
    expect(trigger.querySelector('svg polyline[points="6 9 12 15 18 9"]')).not.toBeNull();
    // No Settings2 icon in the toolbar variant trigger. Lucide renders the
    // Settings2 glyph with two <path d="M19.4 15a1.65..." > children; assert
    // the absence of the relevant path data is meaningless, so instead we
    // assert that no element with aria-label "settings" / no Settings2 svg
    // marker exists. Implementation never imports Settings2 — so the trigger
    // should have exactly one svg (the chevron) plus, possibly, the preset icon.
    const svgs = trigger.querySelectorAll('svg');
    // Sparkles (preset icon) + chevron = 2 SVGs. No third "settings" SVG.
    expect(svgs.length).toBeLessThanOrEqual(2);
  });

  it('renders the preset label for a known preset under variant="toolbar"', () => {
    render(ModelDropdown, {
      props: { value: 'MiniMax image', onChange: vi.fn(), variant: 'toolbar' },
    });
    const trigger = screen.getByRole('combobox', { name: '模型' });
    expect(trigger.textContent).toContain('MiniMax image');
  });

  it('falls back to the raw value + 自定义 chip in the toolbar variant for an unknown model id', () => {
    render(ModelDropdown, {
      props: { value: 'my-custom-deployment', onChange: vi.fn(), variant: 'toolbar' },
    });
    const trigger = screen.getByRole('combobox', { name: '模型' });
    expect(trigger.textContent).toContain('my-custom-deployment');
    expect(trigger.textContent).toContain('自定义');
  });
});

describe('ModelDropdown — toolbar variant: type-ahead disabled, ArrowDown still works', () => {
  it('typing "g" on the closed toolbar trigger does NOT commit gpt-image-2', async () => {
    // Toolbar variant: type-ahead is intentionally disabled to avoid
    // stealing keypresses from the prompt textarea next to it.
    const onChange = vi.fn();
    render(ModelDropdown, {
      props: { value: settings.model, onChange, variant: 'toolbar' },
    });
    const trigger = screen.getByRole('combobox', { name: '模型' });
    await fireEvent.keyDown(trigger, { key: 'g' });
    expect(onChange).not.toHaveBeenCalled();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });

  it('typing "m" on the closed toolbar trigger does NOT commit MiniMax image', async () => {
    const onChange = vi.fn();
    render(ModelDropdown, {
      props: { value: settings.model, onChange, variant: 'toolbar' },
    });
    const trigger = screen.getByRole('combobox', { name: '模型' });
    await fireEvent.keyDown(trigger, { key: 'm' });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('ArrowDown on the closed toolbar trigger still opens the listbox', async () => {
    render(ModelDropdown, {
      props: { value: settings.model, onChange: vi.fn(), variant: 'toolbar' },
    });
    const trigger = screen.getByRole('combobox', { name: '模型' });
    await fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('listbox', { name: '模型选项' })).toBeTruthy();
  });

  it('standalone variant (default) still honours type-ahead — regression for the 10 baseline tests', async () => {
    // Sanity guard: the toolbar behaviour must not leak into the default
    // (standalone) variant — the baseline tests still rely on this.
    const onChange = vi.fn();
    render(ModelDropdown, {
      props: { value: settings.model, onChange },
    });
    const trigger = screen.getByRole('combobox', { name: '模型' });
    await fireEvent.keyDown(trigger, { key: 'g' });
    expect(onChange).toHaveBeenCalledWith('gpt-image-2');
  });

  it('explicit variant="standalone" still honours type-ahead', async () => {
    const onChange = vi.fn();
    render(ModelDropdown, {
      props: { value: settings.model, onChange, variant: 'standalone' },
    });
    const trigger = screen.getByRole('combobox', { name: '模型' });
    await fireEvent.keyDown(trigger, { key: 'm' });
    expect(onChange).toHaveBeenCalledWith('MiniMax image');
  });
});

describe('ModelDropdown — toolbar variant: missingKey amber dot', () => {
  it('renders the amber missingKey dot when the active preset has no API key', () => {
    // No apiKey configured by default (resetSettings sets it to '').
    const { container } = render(ModelDropdown, {
      props: { value: 'gpt-image-2', onChange: vi.fn(), variant: 'toolbar' },
    });
    const trigger = screen.getByRole('combobox', { name: '模型' });
    const dot = trigger.querySelector(
      'span[aria-hidden="true"][title*="密钥"], span[aria-hidden="true"][title*="No API"]',
    );
    expect(dot).not.toBeNull();
    expect(dot!.className).toContain('bg-amber-500');
    expect(dot!.className).toContain('rounded-full');
  });

  it('hides the missingKey dot when an API key is configured', () => {
    settings.apiKey = 'sk-test';
    const { container } = render(ModelDropdown, {
      props: { value: 'gpt-image-2', onChange: vi.fn(), variant: 'toolbar' },
    });
    const trigger = screen.getByRole('combobox', { name: '模型' });
    const dot = trigger.querySelector(
      'span[aria-hidden="true"][title*="密钥"], span[aria-hidden="true"][title*="No API"]',
    );
    expect(dot).toBeNull();
  });

  it('localises the missingKey title to en-US when the locale is English', () => {
    setLocale('en-US');
    render(ModelDropdown, {
      props: { value: 'gpt-image-2', onChange: vi.fn(), variant: 'toolbar' },
    });
    const trigger = screen.getByRole('combobox', { name: '模型' });
    const dot = trigger.querySelector('span[aria-hidden="true"][title="No API key"]');
    expect(dot).not.toBeNull();
    expect(dot!.className).toContain('bg-amber-500');
  });

  it('does NOT render the missingKey dot under variant="standalone"', () => {
    // Dot is toolbar-only; standalone surfaces its own status chips per row.
    const { container } = render(ModelDropdown, {
      props: { value: 'gpt-image-2', onChange: vi.fn(), variant: 'standalone' },
    });
    const trigger = screen.getByRole('combobox', { name: '模型' });
    const dot = trigger.querySelector(
      'span[aria-hidden="true"][title*="密钥"], span[aria-hidden="true"][title*="No API"]',
    );
    expect(dot).toBeNull();
  });

  it('refreshes the missingKey dot when settings.apiKey changes between renders', () => {
    // First render: no key → dot present.
    const first = render(ModelDropdown, {
      props: { value: 'gpt-image-2', onChange: vi.fn(), variant: 'toolbar' },
    });
    const triggerA = screen.getByRole('combobox', { name: '模型' });
    expect(
      triggerA.querySelector(
        'span[aria-hidden="true"][title*="密钥"], span[aria-hidden="true"][title*="No API"]',
      ),
    ).not.toBeNull();
    cleanup();

    // Configure a key, then render again.
    settings.apiKey = 'sk-now-set';
    render(ModelDropdown, {
      props: { value: 'gpt-image-2', onChange: vi.fn(), variant: 'toolbar' },
    });
    const triggerB = screen.getByRole('combobox', { name: '模型' });
    expect(
      triggerB.querySelector(
        'span[aria-hidden="true"][title*="密钥"], span[aria-hidden="true"][title*="No API"]',
      ),
    ).toBeNull();
  });
});

describe('ModelDropdown — toolbar variant: popover "前往设置" footer link', () => {
  it('renders the "前往设置填密钥" link when onOpenSettings is supplied', async () => {
    render(ModelDropdown, {
      props: {
        value: settings.model,
        onChange: vi.fn(),
        variant: 'toolbar',
        onOpenSettings: vi.fn(),
      },
    });
    await fireEvent.click(screen.getByRole('combobox', { name: '模型' }));
    expect(screen.getByRole('button', { name: /前往设置/ })).toBeTruthy();
  });

  it('does NOT render the link when onOpenSettings is omitted', async () => {
    render(ModelDropdown, {
      props: { value: settings.model, onChange: vi.fn(), variant: 'toolbar' },
    });
    await fireEvent.click(screen.getByRole('combobox', { name: '模型' }));
    expect(screen.queryByRole('button', { name: /前往设置/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Open settings/ })).toBeNull();
  });

  it('invokes onOpenSettings AND closes the popover when the link is clicked', async () => {
    const onOpenSettings = vi.fn();
    render(ModelDropdown, {
      props: {
        value: settings.model,
        onChange: vi.fn(),
        variant: 'toolbar',
        onOpenSettings,
      },
    });
    const trigger = screen.getByRole('combobox', { name: '模型' });
    await fireEvent.click(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');

    await fireEvent.click(screen.getByRole('button', { name: /前往设置/ }));
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('listbox', { name: '模型选项' })).toBeNull();
  });

  it('renders the English localised label when the locale is en-US', async () => {
    setLocale('en-US');
    render(ModelDropdown, {
      props: {
        value: settings.model,
        onChange: vi.fn(),
        variant: 'toolbar',
        onOpenSettings: vi.fn(),
      },
    });
    await fireEvent.click(screen.getByRole('combobox', { name: '模型' }));
    expect(screen.getByRole('button', { name: /Open settings/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /前往设置/ })).toBeNull();
  });

  it('the link carries a trailing ChevronRight arrow (lucide chevron-right class)', async () => {
    const { container } = render(ModelDropdown, {
      props: {
        value: settings.model,
        onChange: vi.fn(),
        variant: 'toolbar',
        onOpenSettings: vi.fn(),
      },
    });
    await fireEvent.click(screen.getByRole('combobox', { name: '模型' }));
    const linkBtn = screen.getByRole('button', { name: /前往设置/ });
    // ChevronRight svg sits inside the link; lucide renders it as a
    // <svg class="lucide-chevron-right"> with a path "m9 18 6-6-6-6".
    // The arrow is aria-hidden.
    const chev = linkBtn.querySelector('svg.lucide-chevron-right');
    expect(chev).not.toBeNull();
    expect(chev!.getAttribute('aria-hidden')).toBe('true');
  });
});

describe('ModelDropdown — toolbar variant: preset selection', () => {
  it('clicking an option fires onChange and closes the popover', async () => {
    const onChange = vi.fn();
    render(ModelDropdown, {
      props: { value: settings.model, onChange, variant: 'toolbar' },
    });
    const trigger = screen.getByRole('combobox', { name: '模型' });
    await fireEvent.click(trigger);
    await fireEvent.click(screen.getByRole('option', { name: /MiniMax image/ }));
    expect(onChange).toHaveBeenCalledWith('MiniMax image');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });

  it('marks the active preset row with aria-selected="true" inside the toolbar popover', async () => {
    render(ModelDropdown, {
      props: { value: 'gpt-image-2', onChange: vi.fn(), variant: 'toolbar' },
    });
    await fireEvent.click(screen.getByRole('combobox', { name: '模型' }));
    const active = screen.getByRole('option', { name: /gpt-image-2/ });
    expect(active.getAttribute('aria-selected')).toBe('true');
  });

  it('the "输入自定义模型 ID…" escape row is still reachable in the toolbar variant', async () => {
    render(ModelDropdown, {
      props: { value: settings.model, onChange: vi.fn(), variant: 'toolbar' },
    });
    await fireEvent.click(screen.getByRole('combobox', { name: '模型' }));
    expect(screen.getByRole('option', { name: /输入自定义模型 ID/ })).toBeTruthy();
  });
});

describe('ModelDropdown — toolbar variant: edge cases', () => {
  it('default variant (prop omitted) behaves as standalone — no missingKey dot', () => {
    render(ModelDropdown, { props: { value: settings.model, onChange: vi.fn() } });
    const trigger = screen.getByRole('combobox', { name: '模型' });
    expect(
      trigger.querySelector(
        'span[aria-hidden="true"][title*="密钥"], span[aria-hidden="true"][title*="No API"]',
      ),
    ).toBeNull();
  });

  it('default variant (prop omitted) still honours type-ahead', async () => {
    const onChange = vi.fn();
    render(ModelDropdown, { props: { value: settings.model, onChange } });
    const trigger = screen.getByRole('combobox', { name: '模型' });
    await fireEvent.keyDown(trigger, { key: 'g' });
    expect(onChange).toHaveBeenCalledWith('gpt-image-2');
  });

  it('variant="toolbar" + disabled=true: trigger does not respond to click', async () => {
    render(ModelDropdown, {
      props: {
        value: settings.model,
        onChange: vi.fn(),
        variant: 'toolbar',
        disabled: true,
      },
    });
    const trigger = screen.getByRole('combobox', { name: '模型' });
    await fireEvent.click(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('listbox', { name: '模型选项' })).toBeNull();
  });

  it('variant="toolbar" + size="compact": trigger uses compact padding (px-2 py-1)', () => {
    render(ModelDropdown, {
      props: {
        value: settings.model,
        onChange: vi.fn(),
        variant: 'toolbar',
        size: 'compact',
      },
    });
    const trigger = screen.getByRole('combobox', { name: '模型' });
    expect(trigger.className).toContain('px-2');
    expect(trigger.className).toContain('py-1');
    expect(trigger.className).not.toContain('py-1.5');
    expect(trigger.className).not.toContain('px-2.5');
  });

  it('variant="toolbar" + size="default": trigger uses default padding (px-2.5 py-1.5)', () => {
    render(ModelDropdown, {
      props: {
        value: settings.model,
        onChange: vi.fn(),
        variant: 'toolbar',
        size: 'default',
      },
    });
    const trigger = screen.getByRole('combobox', { name: '模型' });
    expect(trigger.className).toContain('px-2.5');
    expect(trigger.className).toContain('py-1.5');
  });
});