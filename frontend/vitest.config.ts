import { defineConfig } from 'vitest/config';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [tailwindcss(), svelte({ hot: false })],
  resolve: {
    alias: [
      // Svelte's `exports` map defaults to the server build; force the
      // client (browser) build in Vitest so @testing-library/svelte can
      // call `mount(...)`. Use a regex to match only the bare `svelte`
      // import and not subpaths like `svelte/internal/client`.
      { find: /^svelte$/, replacement: new URL('./node_modules/svelte/src/index-client.js', import.meta.url).pathname },
    ],
  },
  test: {
    environment: 'happy-dom',
    setupFiles: ['./tests/setup.ts'],
    globals: true,
    // e2e specs are run by Playwright (`npm run test:e2e`), not vitest.
    exclude: ['**/node_modules/**', '**/dist/**', '**/tests/e2e/**'],
  },
});
