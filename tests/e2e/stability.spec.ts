import { expect, test } from '@playwright/test';
import { published } from './catalog';

test('loading IBM Plex Mono keeps the empty Work card in place', async ({ page }) => {
  test.skip(published.length > 0, 'Empty catalog only');
  await page.setViewportSize({ width: 412, height: 823 });
  const fonts = Promise.withResolvers<void>();
  await page.route('**/*.woff2', async (route) => {
    await fonts.promise;
    await route.continue();
  });
  const card = page.locator('.work-empty');
  let before;
  try {
    await page.goto('/work', { waitUntil: 'domcontentloaded' });
    before = await card.boundingBox();
  } finally {
    fonts.resolve();
  }
  await page.evaluate(() => document.fonts.ready);
  const after = await card.boundingBox();
  expect(before).not.toBeNull();
  expect(after).not.toBeNull();
  expect(Math.abs(after!.y - before!.y)).toBeLessThan(2);
});

test('both portraits use their approved formats and stay locally cacheable', async ({ page }) => {
  for (const path of ['/', '/about']) {
    const image = page.waitForResponse(
      (r) => r.request().resourceType() === 'image' && r.url().includes('/images/viktor-2026-'),
    );
    await page.goto(path);
    const response = await image;
    const bytes = await response.body();
    if (path === '/') expect(bytes.toString('ascii', 12, 16)).toBe('VP8L');
    else expect(bytes.toString('ascii', 4, 12)).toBe('ftypavif');
    if (process.env.TEST_DEV !== '1')
      expect(response.headers()['cache-control']).toContain('max-age=86400');
    await expect(page.locator('picture img').first()).toHaveAttribute('loading', 'eager');
  }
});
