import { expect, test } from '@playwright/test';

for (const prefix of ['', '/ru']) {
  test('navigation never composites the previous page ' + (prefix || '/en'), async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({
      reducedMotion: 'no-preference',
      colorScheme: prefix ? 'dark' : 'light',
    });
    await page.goto(prefix || '/');
    await expect(page.locator('.portrait-intro')).toBeHidden();
    await page.evaluate(() => {
      document.addEventListener('animationstart', (event) => {
        if (event.pseudoElement.startsWith('::view-transition')) {
          document.documentElement.dataset.snapshot = event.pseudoElement;
        }
      });
    });
    for (const path of ['/contact', '/about', '/work', '']) {
      const url = prefix + path || '/';
      const link = page.locator('.site-nav a[href="' + url + '"]');
      await (path === '/contact' ? link.locator('svg') : link).click();
      await expect(page).toHaveURL(url);
      await expect(page.locator('main:visible')).toHaveCount(1);
      await expect(page.locator('.route-progress')).not.toHaveAttribute('data-phase');
      await expect(page.locator('html')).not.toHaveAttribute('data-snapshot');
    }
  });
}
