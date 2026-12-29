import { AxeBuilder } from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

async function checkAccessibility(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(
    violations.map(({ id, nodes }) => [id, nodes.map((n) => [n.target, n.failureSummary])]),
  ).toEqual([]);
}

test('skip link and keyboard theme selection have visible focus', async ({ page }) => {
  await page.goto('/');
  const system = page.getByRole('radio', { name: 'System' });
  await expect(system).toBeChecked();
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Skip to content' });
  await expect(skip).toBeFocused();
  await expect(skip).toHaveCSS('outline-style', 'solid');
  await expect(skip).toBeInViewport();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(system).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  const dark = page.getByRole('radio', { name: 'Dark' });
  await expect(dark).toBeFocused();
  await expect(dark).toBeChecked();
  await expect(page.locator('.theme-picker :checked + span')).toHaveCSS('outline-width', '3px');
  await page.keyboard.press('Tab');
  await expect(page.locator('.theme-picker button')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'View projects' })).toBeFocused();
});

test.describe('touch', () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 700 } });

  test('Russian controls, modal and language navigation respond to taps', async ({ page }) => {
    await page.goto('/ru/404');
    await page.getByRole('radio', { name: 'Тёмная' }).tap();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.getByRole('button', { name: 'О версии' }).tap();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeInViewport({ ratio: 1 });
    await dialog.getByRole('button', { name: 'Закрыть окно' }).tap();
    await page.getByRole('link', { name: 'English' }).tap();
    await expect(page.getByRole('radio', { name: 'Dark' })).toBeChecked();
  });
});

test('reduced motion removes transitions and dialog entry animation', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/404');
  await expect(page.getByRole('radio', { name: 'System' })).toBeChecked();
  const trigger = page.getByRole('button', { name: 'Preview notes' });
  await expect(trigger).toHaveCSS('transition-duration', /^0s(, 0s)*$/);
  await trigger.click();
  await expect(page.getByRole('dialog')).toHaveCSS('animation-name', 'none');
});

for (const locale of ['en', 'ru'] as const) {
  const ru = locale === 'ru';
  const path = ru ? '/ru' : '/';
  const names = ru ? { light: 'Светлая', dark: 'Тёмная' } : { light: 'Light', dark: 'Dark' };
  for (const mode of ['light', 'dark'] as const) {
    test(`${locale} ${mode} accessible page, dialog focus and dismissal`, async ({ page }) => {
      await page.goto(ru ? '/ru/404' : '/404');
      await page.getByRole('radio', { name: names[mode] }).check();
      await checkAccessibility(page);
      const trigger = page.getByRole('button', { name: ru ? 'О версии' : 'Preview notes' });
      await trigger.press('Enter');
      const dialog = page.getByRole('dialog', {
        name: ru ? 'О предварительной версии' : 'About this preview',
      });
      const close = dialog.getByRole('button', { name: ru ? 'Закрыть окно' : 'Close dialog' });
      await expect(close).toBeFocused();
      await checkAccessibility(page);
      await page.keyboard.press('Tab');
      expect(
        await page.evaluate(
          () =>
            document.activeElement === document.body || !!document.activeElement?.closest('dialog'),
        ),
      ).toBe(true);
      await page.keyboard.press('Escape');
      await expect(dialog).not.toBeVisible();
      await expect(trigger).toBeFocused();
      await trigger.click();
      await close.click();
      await expect(trigger).toBeFocused();
    });

    test(`${locale} ${mode} responsive preview and touch targets`, async ({ page }) => {
      await page.goto(path);
      const group = page.getByRole('group', { name: ru ? 'Цветовая тема' : 'Color theme' });
      await group.getByRole('radio', { name: names[mode] }).check();
      await expect(page.locator('html')).toHaveAttribute('data-theme', mode);
      await page.evaluate(() => document.fonts.ready.then(() => true));
      const fonts = await page.evaluate(async () => {
        const family = getComputedStyle(document.body).fontFamily;
        return Promise.all(
          [400, 500, 600].map(async (weight) => {
            const [face] = await document.fonts.load(`${weight} 32px ${family}`, 'ЖёЁAa—@');
            return [face.family, face.weight, face.status];
          }),
        );
      });
      for (const [index, [family, weight, status]] of fonts.entries()) {
        expect(family).toMatch(/plex/i);
        expect(weight).toBe(String(400 + index * 100));
        expect(status).toBe('loaded');
      }
      for (const [width, height] of [
        [320, 700],
        [375, 812],
        [768, 1024],
        [1024, 768],
        [1440, 900],
      ]) {
        await page.setViewportSize({ width, height });
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
          width,
        );
        // Keep Next's development toolbar outside the application's target audit.
        const targets = await page
          .locator('.site-shell')
          .locator('a:visible,button:visible,input:visible')
          .evaluateAll((nodes) =>
            nodes
              .map((node) => node.getBoundingClientRect())
              .filter((rect) => rect.height < 44 || rect.width < 44),
          );
        expect(targets).toEqual([]);
        if (process.env.CAPTURE_DESIGN === '1') {
          await page.mouse.move(0, 0);
          await page.evaluate(async () => {
            await Promise.all(Array.from(document.images, (image) => image.decode()));
          });
          await page.screenshot({
            path: `.tools/review/layout/home/${locale}-${mode}-${width}.png`,
            fullPage: true,
            animations: 'disabled',
          });
        }
      }
    });
  }
}
