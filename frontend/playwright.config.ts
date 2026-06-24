import { defineConfig, devices } from '@playwright/test';

/**
 * Playwright config for the Svelte 5 PWA frontend.
 *
 * - Reuses the production build emitted by `npm run build` via `vite preview`.
 * - Boots a tiny stub backend in `globalSetup` so /api/* and /ws/* return
 *   predictable responses — keeps the e2e suite independent of the real
 *   FastAPI server and avoids hitting external image-generation services.
 */
export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: process.env.CI ? 'list' : 'list',
  use: {
    baseURL: 'http://127.0.0.1:4173',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: {
    // `vite preview` serves the production build on port 4173 by default.
    command: 'npx vite preview --port 4173 --host 127.0.0.1',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
    stdout: 'pipe',
    stderr: 'pipe',
  },
});
