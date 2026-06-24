import { describe, it, expect, beforeEach } from 'vitest';
import { settings, resetSettings } from '../../src/lib/stores/settings.svelte';

describe('settings store', () => {
  beforeEach(() => {
    localStorage.clear();
    resetSettings();
  });

  it('initializes with sensible defaults', () => {
    expect(settings.endpoint).toMatch(/images\/generations/);
    expect(settings.model).toBe('gpt-image-2');
    expect(settings.theme).toBe('auto');
  });

  it('persists changes to localStorage', async () => {
    settings.apiKey = 'sk-test';
    settings.theme = 'dark';
    // Wait for the store's microtask-debounced write to flush. The store
    // coalesces multiple sync changes into a single write so two
    // back-to-back assignments only result in one setItem call; await
    // a few microtask cycles to let that flush complete.
    await new Promise((r) => setTimeout(r, 10));
    const raw = JSON.parse(localStorage.getItem('imgtest:settings')!);
    expect(raw.apiKey).toBe('sk-test');
    expect(raw.theme).toBe('dark');
  });
});
