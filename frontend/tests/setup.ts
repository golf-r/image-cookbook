import '@testing-library/svelte/vitest';

// happy-dom 20.x ships an empty `localStorage` shim that lacks the standard
// methods (`clear`, `setItem`, ...). Provide a minimal in-memory polyfill so
// the settings store's persistence layer can run in tests.
if (typeof globalThis !== 'undefined') {
  const g = globalThis as any;
  if (g.localStorage && typeof g.localStorage.clear !== 'function') {
    const store = new Map<string, string>();
    g.localStorage = {
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      setItem: (k: string, v: string) => { store.set(k, String(v)); },
      removeItem: (k: string) => { store.delete(k); },
      clear: () => { store.clear(); },
      key: (i: number) => Array.from(store.keys())[i] ?? null,
      get length() { return store.size; },
    };
  }
}
