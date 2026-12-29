import { expect, test } from '@playwright/test';
import { expectedRobots } from './catalog';

test('renders the English homepage with environment-specific robots at mobile width', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const response = await page.goto('/');
  expect(response?.status()).toBe(200);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', expectedRobots);
  await expect(page.getByRole('heading', { level: 1, name: "Hi, I'm Viktor." })).toBeVisible();
  await expect(page.getByRole('main')).toHaveCSS('display', 'grid');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
