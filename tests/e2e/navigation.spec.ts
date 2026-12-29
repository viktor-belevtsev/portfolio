import { expect, test, type Page } from '@playwright/test';
import { noticesVisible, published } from './catalog';
import { AxeBuilder } from '@axe-core/playwright';

async function fits(page: Page) {
  const violations = await page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const issues = Array.from(
      document.querySelectorAll<HTMLElement>('header a, header button, header input, footer a'),
    )
      .filter((node) => {
        const rect = node.getBoundingClientRect();
        if (!rect.width) return false;
        return (
          rect.left < 0 ||
          rect.right > width ||
          rect.width < 44 ||
          rect.height < 44 ||
          node.scrollWidth > node.clientWidth + 1
        );
      })
      .map((node) => node.outerHTML.slice(0, 100));
    if (document.documentElement.scrollWidth > width) issues.push('page overflow');
    return issues;
  });
  expect(violations).toEqual([]);
}

for (const locale of ['en', 'ru'] as const) {
  const ru = locale === 'ru';
  const prefix = ru ? '/ru' : '';
  const home = prefix || '/';
  const open = ru ? 'Открыть меню' : 'Open navigation';
  const close = ru ? 'Закрыть меню' : 'Close navigation';
  const labels = ru
    ? ['Главная', 'Проекты', 'Обо мне', 'Контакты']
    : ['Home', 'Work', 'About', 'Contact'];
  const navigation = ru ? 'Основная навигация' : 'Main navigation';
  test(`${locale} desktop landmarks, active pages, contact and return to top`, async ({ page }) => {
    await page.goto(home);
    const nav = page.getByRole('navigation', { name: navigation });
    await expect(page.getByRole('banner')).toHaveCount(1);
    await expect(page.getByRole('main')).toHaveCount(1);
    await expect(page.getByRole('contentinfo')).toHaveCount(1);
    await expect(page.getByRole('button', { name: open })).toBeHidden();
    await expect(nav.getByRole('link')).toHaveText(labels);
    for (const [index, slug] of [
      [1, '/work'],
      [2, '/about'],
      [0, ''],
    ] as const) {
      await nav.getByRole('link', { name: labels[index], exact: true }).click();
      await expect(page).toHaveURL(prefix + slug || '/');
      await expect(nav.locator('[aria-current="page"]')).toHaveText([labels[index]]);
      await expect(page.locator('footer')).toContainText(
        ru ? '© 2026 Виктор Белёвцев' : '© 2026 Viktor Belevtsev',
      );
    }
    await nav.getByRole('link', { name: labels[3] }).press('Enter');
    await expect(page).toHaveURL(prefix + '/contact');
    await expect(page.locator('main .contact-actions a')).toHaveCount(3);
    await fits(page);
    await page.getByRole('link', { name: ru ? 'Наверх' : 'Back to top' }).press('Enter');
    await expect(page.locator('.site-brand')).toBeFocused();
    await page.goto(prefix + '/unknown');
    await expect(nav.locator('[aria-current]')).toHaveCount(0);
    await expect(page.getByRole('contentinfo')).toBeVisible();
    await page.getByRole('link', { name: ru ? 'English' : 'Русский' }).click();
    await expect(page.locator('html')).toHaveAttribute('lang', ru ? 'en' : 'ru');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      ru ? 'Page not found' : 'Страница не найдена',
    );
  });
  test(`${locale} mobile keyboard, disclosure, Escape, focus restoration and reduced motion`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(home);
    const toggle = page.locator('header .site-toggle');
    await expect(toggle).toHaveAccessibleName(open);
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByRole('navigation')).toBeHidden();
    await toggle.press('Enter');
    const nav = page.getByRole('navigation', { name: navigation });
    await expect(toggle).toHaveAttribute('aria-controls', (await nav.getAttribute('id'))!);
    await expect(toggle).toHaveAccessibleName(close);
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(toggle).toHaveCSS('transition-duration', /^0s(, 0s)*$/);
    await expect(nav).toHaveCSS('animation-name', 'none');
    await page.keyboard.press('Tab');
    await expect(nav.getByRole('link').first()).toBeFocused();
    await expect(nav.getByRole('link').first()).toHaveCSS('outline-style', 'solid');
    await page.keyboard.press('Escape');
    await expect(toggle).toBeFocused();
    await expect(nav).toBeHidden();
    await page.keyboard.press('Space');
    await expect(nav).toBeVisible();
    await nav.getByRole('link').last().press('Tab');
    await expect(page.getByRole('link', { name: ru ? 'English' : 'Русский' })).toBeFocused();
    await expect(nav).toBeHidden();
    await toggle.click();
    await nav.getByRole('link').last().click();
    await expect(page).toHaveURL(prefix + '/contact');
    await expect(page.locator('main .contact-actions a')).toHaveCount(3);
    await fits(page);
    await expect(nav).toBeHidden();
  });
  for (const mode of ['light', 'dark'] as const) {
    test(`${locale} ${mode} mobile menu, accessibility, routes, controls and resize`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 375, height: 812 });
      await page.goto(home);
      const radio = page.locator(`input[value="${mode}"]`);
      await radio.check();
      const toggle = page.locator('header .site-toggle');
      const nav = page.getByRole('navigation', { name: navigation });
      await page.evaluate(() => document.fonts.ready.then(() => true));
      for (const width of [320, 375]) {
        await page.setViewportSize({ width, height: width === 320 ? 700 : 812 });
        await fits(page);
        await toggle.click();
        await expect(nav.getByRole('link')).toHaveText(labels);
        await fits(page);
        if (process.env.CAPTURE_DESIGN === '1')
          await page.screenshot({
            path: `.tools/review/layout/interaction/${locale}-${mode}-${width}-menu.png`,
            fullPage: true,
            animations: 'disabled',
          });
        await toggle.click();
      }
      for (const state of ['closed', 'open']) {
        if (state === 'open') await toggle.click();
        const { violations } = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
          .analyze();
        expect(violations.map((v) => [v.id, v.nodes.map((node) => node.target)])).toEqual([]);
      }
      await nav.getByRole('link', { name: labels[1] }).click();
      await expect(page).toHaveURL(prefix + '/work');
      await expect(nav).toBeHidden();
      await expect(radio).toBeChecked();
      await toggle.click();
      await expect(nav.locator('[aria-current]')).toHaveText([labels[1]]);
      for (const width of [768, 1024, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await expect(toggle).toBeHidden();
        await expect(nav).toBeVisible();
        await fits(page);
      }
      await page.setViewportSize({ width: 375, height: 812 });
      await expect(nav).toBeHidden();
      await toggle.click();
      const other = mode === 'light' ? 'dark' : 'light';
      await page.locator(`input[value="${other}"]`).check();
      await expect(nav).toBeHidden();
      await expect(page.locator('html')).toHaveAttribute('data-theme', other);
      await toggle.click();
      await page.getByRole('link', { name: ru ? 'English' : 'Русский' }).click();
      await expect(page).toHaveURL(ru ? '/work' : '/ru/work');
      await expect(toggle).toHaveAttribute('aria-expanded', 'false');
      await expect(page.locator(`input[value="${other}"]`)).toBeChecked();
      await fits(page);
    });
  }
}

test.describe('touch navigation', () => {
  test.use({ hasTouch: true, viewport: { width: 375, height: 812 } });

  test('taps open and dismiss navigation without swallowing the next action', async ({ page }) => {
    await page.goto('/ru');
    const toggle = page.locator('header .site-toggle');
    const nav = page.getByRole('navigation');
    await toggle.tap();
    await expect(nav).toBeVisible();
    await nav.getByRole('link', { name: 'Обо мне' }).tap();
    await expect(page).toHaveURL('/ru/about');
    await expect(nav).toBeHidden();
    await toggle.tap();
    await expect(nav).toBeVisible();
    await page.getByRole('link', { name: 'Смотреть работы' }).tap();
    await expect(page).toHaveURL('/ru/work');
    await expect(nav).toBeHidden();
    await toggle.tap();
    await page.getByRole('heading', { level: 1 }).tap();
    await expect(nav).toBeHidden();
  });
});

test('resizing across the navigation breakpoint keeps keyboard focus usable', async ({ page }) => {
  await page.setViewportSize({ width: 767, height: 900 });
  await page.goto('/about');
  const toggle = page.locator('header .site-toggle');
  await toggle.press('Enter');
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await page.setViewportSize({ width: 768, height: 900 });
  await expect(page.getByRole('navigation').getByRole('link', { name: 'About' })).toBeFocused();
  await page.setViewportSize({ width: 767, height: 900 });
  await expect(toggle).toBeFocused();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
});

test.describe('progressive navigation', () => {
  test.use({ viewport: { width: 320, height: 700 }, javaScriptEnabled: false });
  test('mobile links work without scripts', async ({ page }) => {
    await page.goto('/ru');
    await expect(page.getByRole('banner').getByRole('button')).toHaveCount(0);
    await page.getByRole('navigation').getByRole('link', { name: 'Проекты' }).click();
    await expect(page).toHaveURL('/ru/work');
    // A native navigation can commit the URL before the new stylesheet loads.
    await page.waitForLoadState('load');
    await expect(page.getByRole('banner').getByRole('button')).toHaveCount(0);
    await fits(page);
  });
});

// Pointer activation scrolls only. Enter keeps native fragment navigation.
for (const mobile of [false, true]) {
  test.describe(mobile ? 'touch' : 'mouse', () => {
    test.use({
      hasTouch: mobile,
      viewport: mobile ? { width: 375, height: 740 } : { width: 1440, height: 900 },
      reducedMotion: 'reduce',
    });
    for (const prefix of ['', '/ru']) {
      for (const theme of ['light', 'dark'] as const) {
        test(`return to top and theme controls ${prefix || 'en'} ${theme}`, async ({ page }) => {
          await page.emulateMedia({ colorScheme: theme });
          for (const path of [
            '',
            '/work',
            '/about',
            '/contact',
            '/404',
            ...published.map(({ slug }) => '/work/' + slug),
            ...(noticesVisible ? ['/privacy', '/cookies'] : []),
          ]) {
            await page.goto(prefix + path || '/');
            const picker = page.locator('.theme-picker');
            await expect(picker).toBeEnabled();
            await expect(picker.getByRole('radio')).toHaveCount(3);
            await expect(
              page.locator('header .preferences-button, header dialog, .theme-picker button'),
            ).toHaveCount(0);
            const reset = page.locator('.preferences-button');
            await expect(reset).toHaveCount(path === '/cookies' ? 1 : 0);
            if (path === '/cookies') {
              if (mobile) await reset.tap();
              else await reset.click();
              const dialog = page.getByRole('dialog');
              await expect(dialog).toBeVisible();
              await dialog.getByRole('button').first().click();
              await expect(dialog).toBeHidden();
            }
            const back = page.locator('footer a[href="#top"]');
            if (!path) {
              await expect(back).toHaveCount(0);
              continue;
            }
            const brand = page.locator('.site-brand');
            const before = page.url();
            await page.evaluate(() => {
              document.addEventListener('focusin', (event) => {
                if (event.target instanceof Element && event.target.matches('header, .site-brand'))
                  document.body.dataset.returnFocus = 'unexpected';
              });
            });
            for (let attempt = 0; attempt < (path === '/about' ? 2 : 1); attempt++) {
              if (mobile) await back.tap();
              else await back.click();
              await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
              expect(page.url()).toBe(before);
              await expect(brand).not.toBeFocused();
              expect(
                await page.evaluate(() => {
                  const targets = document.querySelectorAll(
                    'header, .site-brand, :focus, :focus-visible',
                  );
                  return {
                    transfer: document.body.dataset.returnFocus ?? null,
                    outlines: Array.from(targets)
                      .filter((el) => {
                        const css = getComputedStyle(el);
                        return css.outlineStyle !== 'none' && parseFloat(css.outlineWidth) > 0;
                      })
                      .map((el) => el.tagName),
                  };
                }),
              ).toEqual({ transfer: null, outlines: [] });
            }
            await back.focus();
            await page.keyboard.press('Enter');
            await expect(brand).toBeFocused();
            await expect(brand).toHaveCSS('outline-style', 'solid');
            await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
          }
        });
      }
    }
  });
}

test.describe('native return link', () => {
  test.use({
    javaScriptEnabled: false,
    reducedMotion: 'reduce',
    viewport: { width: 375, height: 720 },
  });
  test('returns to the beginning without hydration', async ({ page }) => {
    await page.goto('/about');
    const link = page.locator('footer a[href="#top"]');
    await link.scrollIntoViewIfNeeded();
    await expect(page.getByRole('banner')).not.toBeInViewport();
    await link.click();
    await expect(page.getByRole('banner')).toBeInViewport();
    await expect(page).toHaveURL('/about#top');
  });
});
