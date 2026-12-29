import { test, expect } from '@playwright/test';

test('approved mark, responsive rail and adaptive favicon', async ({ page, request }) => {
  const svg = await request.get('/images/vb.svg');
  expect(svg.ok()).toBe(true);
  const icon = await svg.text();
  expect(icon).toContain('prefers-color-scheme:dark');
  const ico = await (await request.get('/favicon.ico')).body();
  expect([ico[6], ico[22], ico[38]]).toEqual([16, 32, 48]);
  const palettes = new Set();
  for (const path of ['/', '/ru', '/about', '/ru/work']) {
    await page.goto(path);
    const logo = page.locator('.site-brand .brand-mark');
    await expect(logo).toBeVisible();
    await expect(logo).toHaveAttribute('aria-hidden', 'true');
    await expect(page.locator('link[rel=icon][href="/images/vb.svg"]')).toHaveCount(1);
    expect(icon).toContain('d="' + (await logo.locator('path').getAttribute('d')) + '"');
    if (path === '/' || path === '/ru') {
      const height = (await page.locator('.language-link').boundingBox())!.height;
      expect(height).toBeGreaterThanOrEqual(44);
      expect(height).toBeLessThanOrEqual(64);
    }
    for (const mode of ['light', 'dark']) {
      await page.locator('input[value="' + mode + '"]').check();
      await expect(page.locator('html')).toHaveAttribute('data-theme', mode);
      await expect
        .poll(() => logo.evaluate((el) => getComputedStyle(el).color))
        .toBe(mode === 'light' ? 'rgb(25, 26, 28)' : 'rgb(245, 245, 244)');
      palettes.add(await logo.evaluate((el) => getComputedStyle(el).color));
    }
  }
  expect(palettes.size).toBe(2);
});
