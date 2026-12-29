import { test, expect } from '@playwright/test';
import { published } from './catalog';
import { AxeBuilder } from '@axe-core/playwright';
import { readFileSync } from 'node:fs';

const gallery = published.find((item) => (item.screenshots?.length ?? 0) > 1);
if (gallery)
  for (const prefix of ['', '/ru']) {
    test('gallery, keyboard, touch and image recovery ' + (prefix || 'en'), async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width: 375, height: 812 });
      await page.goto(prefix + '/work/' + gallery.slug);
      const links = page.locator('.gallery-grid figure a'),
        modal = page.locator('.viewer');
      const first = links.first();
      const url = await first.getAttribute('href');
      expect(
        await page.evaluate(
          (src) => performance.getEntriesByName(new URL(src!, location.href).href).length,
          url,
        ),
      ).toBe(0);
      await page.route('**' + url, (r) => r.abort(), { times: 1 });
      await first.press('Enter');
      await expect(modal.getByRole('alert')).toBeVisible();
      await modal.getByRole('alert').getByRole('button').click();
      await expect(modal.locator('[role=status]')).toHaveCount(0);
      await expect(modal.locator('img')).toHaveJSProperty('src', new URL(url!, page.url()).href);
      await expect(page.locator('html')).toHaveCSS('overflow', 'hidden');
      await page.keyboard.press('ArrowRight');
      await expect(modal.locator('img')).toHaveJSProperty(
        'src',
        new URL((await links.nth(1).getAttribute('href'))!, page.url()).href,
      );
      await page.keyboard.press('ArrowLeft');
      const stage = modal.locator('.viewer-stage');
      await stage.dispatchEvent('touchstart', {
        touches: [{ identifier: 1, clientX: 240, clientY: 120 }],
      });
      await stage.dispatchEvent('touchend', {
        changedTouches: [{ identifier: 1, clientX: 90, clientY: 110 }],
      });
      await expect(modal.locator('.viewer-bar')).toContainText('2 /');
      await modal.locator('button[aria-pressed]').click();
      await expect(stage).toHaveAttribute('data-zoom', 'true');
      await expect(modal.locator('img')).toBeVisible();
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze();
      expect(violations.map((v) => [v.id, v.nodes[0].target])).toEqual([]);
      await page.keyboard.press('Escape');
      await expect(first).toBeFocused();
      await expect(page.locator('html')).not.toHaveCSS('overflow', 'hidden');
    });
  }
for (const prefix of ['', '/ru']) {
  const locale = prefix ? 'ru' : 'en';
  const article = published.find((p) =>
    /^\x60{3}\w+/m.test(
      readFileSync('src/content/projects/' + p.slug + '/' + locale + '.mdx', 'utf8'),
    ),
  );
  if (article)
    test('copy original code and show localized feedback ' + locale, async ({ page }) => {
      await page.addInitScript(() => {
        let copied = '';
        Object.defineProperty(navigator, 'clipboard', {
          configurable: true,
          value: {
            writeText: async (value: string) => {
              copied = value;
            },
            readText: async () => copied,
          },
        });
      });
      await page.goto(prefix + '/work/' + article.slug);
      const block = page.locator('.snippet').first();
      const code = await block.locator('code').textContent();
      expect(code).toBeTruthy();
      await expect(block.locator('code span').first()).toHaveAttribute('style', /--night/);
      await block.getByRole('button').press('Enter');
      await expect(block.getByRole('button')).toContainText(prefix ? 'Скопировано' : 'Copied');
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(code);
      await page.evaluate(() =>
        Object.defineProperty(navigator, 'clipboard', { value: undefined }),
      );
      await block.getByRole('button').click();
      await expect(block.getByRole('button')).toContainText(prefix ? 'вручную' : 'manually');
    });
}
