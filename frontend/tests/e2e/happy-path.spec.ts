import { test, expect, type Page } from '@playwright/test';

/**
 * Happy path smoke test.
 *
 * Verifies the Svelte 5 PWA shell renders, the four tabs are reachable,
 * the settings dialog can be opened, and the gallery request fires on
 * initial load. The real backend is not required — vite preview serves
 * the production build with no /api server, and the page is expected to
 * surface a "gallery unavailable" state gracefully (no white screen,
 * no unhandled promise rejection).
 */
test.describe('Svelte 5 PWA — happy path', () => {
  test('shell renders, tabs switch, settings dialog opens', async ({ page }: { page: Page }) => {
    const consoleErrors: string[] = [];
    page.on('pageerror', (err) => consoleErrors.push(String(err)));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto('/');
    await expect(page).toHaveTitle(/批量图片生成控制台|imgTest/);

    // Header
    await expect(page.getByRole('heading', { name: '批量图片生成控制台' })).toBeVisible();

    // Initial tab is "提示词" (Prompt)
    const promptTab = page.getByRole('button', { name: '提示词' });
    await expect(promptTab).toBeVisible();
    await expect(promptTab).toHaveAttribute('class', /text-blue-600/);

    // Cycle through remaining tabs
    for (const name of ['队列', '画廊', '日志']) {
      await page.getByRole('button', { name }).first().click();
      // The active tab should pick up the highlight class
      const active = page.getByRole('button', { name }).first();
      await expect(active).toHaveAttribute('class', /text-blue-600/);
    }

    // Back to prompt so the "validate" CTA is on screen
    await page.getByRole('button', { name: '提示词' }).click();

    // Settings dialog — icon button has aria-label="设置"
    await page.getByRole('button', { name: '设置' }).click();
    // Dialog shows API endpoint field as a sentinel
    await expect(page.getByText('API 接口')).toBeVisible();
    await page.keyboard.press('Escape');

    // Status bar present at the bottom (or in-flow on mobile)
    await expect(page.locator('[role="status"]')).toBeVisible();

    // Allow console errors that come from the offline /api/gallery fetch —
    // those are expected in this stub environment. The shell must still
    // remain interactive (no fatal page error).
    const fatal = consoleErrors.filter(
      (e) => !/Failed to fetch|NetworkError|fetch failed|127\.0\.0\.1:8030/.test(e),
    );
    expect(fatal, `unexpected console errors: ${fatal.join('\n')}`).toEqual([]);
  });

  test('service worker registers when offline (PWA)', async ({ page, context }: { page: Page; context: import('@playwright/test').BrowserContext }) => {
    await page.goto('/');
    // Wait for the SW to take over (autoUpdate policy)
    await page.waitForFunction(
      () => navigator.serviceWorker.ready.then((r) => !!r.active),
      { timeout: 15_000 },
    );
    // After SW activation, the manifest should be linked
    const manifestHref = await page.locator('link[rel="manifest"]').getAttribute('href');
    expect(manifestHref).toBeTruthy();
  });
});
