import { expect, test, type Page } from '@playwright/test';
import { published } from './catalog';

const entries = published
  .filter((p) => p.featured)
  .sort((a, b) => a.order - b.order || (a.slug < b.slug ? -1 : 1));
const project = (i: number) => '/work/' + entries[i].slug;
const running = (page: Page, value: boolean) =>
  expect(page.locator('.reel')).toHaveAttribute('data-running', String(value));

test('server HTML retains one usable card and no dead controls without scripting', async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({ baseURL, javaScriptEnabled: false });
  try {
    await page.goto('/ru');
    const link = page.locator('.first:is(a), .reel-link');
    await expect(link).toHaveCount(1);
    await expect(link).toHaveAttribute('href', '/ru' + (entries.length ? project(0) : '/work'));
    await expect(page.locator('.reel-buttons button:visible')).toHaveCount(0);
    await link.click();
    await expect(page).toHaveURL('/ru' + (entries.length ? project(0) : '/work'));
  } finally {
    await page.close();
  }
});

if (entries.length >= 2) {
  for (const locale of ['en', 'ru'] as const) {
    test(
      locale + ' crossfade keeps one target during rapid keyboard navigation',
      async ({ page }) => {
        const prefix = locale === 'ru' ? '/ru' : '';
        await page.setViewportSize({ width: 375, height: 812 });
        await page.emulateMedia({ reducedMotion: 'no-preference' });
        await page.goto(prefix || '/');
        await running(page, true);
        await page.evaluate(() => document.fonts.ready);
        const reel = page.locator('.reel');
        const link = reel.getByRole('link');
        await link.focus();
        const before = await reel.boundingBox();
        const transitions = await link.evaluate(async (node) => {
          node.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
          await new Promise(requestAnimationFrame);
          return node
            .getAnimations({ subtree: true })
            .filter((a) => a instanceof CSSAnimation && a.animationName.startsWith('reel-'))
            .map((a) => {
              const effect = a.effect as KeyframeEffect;
              const frames = effect.getKeyframes();
              return {
                opacity: frames.map((f) => Number(f.opacity)),
                transform: frames.some((f) => 'transform' in f),
                duration: effect.getTiming().duration,
              };
            });
        });
        expect(transitions).toHaveLength(2);
        expect(transitions).toEqual(
          expect.arrayContaining([
            { opacity: [0, 1], transform: false, duration: 260 },
            { opacity: [1, 0], transform: false, duration: 260 },
          ]),
        );
        for (const key of ['ArrowRight', 'ArrowLeft', 'ArrowLeft', 'ArrowRight'])
          await page.keyboard.press(key);
        await expect(link).toBeFocused();
        await expect(link).toHaveAttribute('href', prefix + project(1));
        await expect(reel.getByRole('heading')).toHaveText(entries[1][locale].title);
        expect(await reel.boundingBox()).toEqual(before);
        await page.keyboard.press('Enter');
        await expect(page).toHaveURL(prefix + project(1));
      },
    );
  }

  test('holding a control and changing slides keep the card stationary', async ({ page }) => {
    await page.goto('/');
    await running(page, true);
    await page.evaluate(() => document.fonts.ready);
    const reel = page.locator('.reel');
    await reel.locator('button').last().hover();
    const before = await reel.boundingBox();
    await page.mouse.down();
    expect(await reel.boundingBox()).toEqual(before);
    await page.mouse.up();
    await expect(reel.locator('a')).toHaveAttribute('href', project(1));
    expect(await reel.boundingBox()).toEqual(before);
  });

  test('eight seconds of visible time, with independent hover, focus and explicit pause', async ({
    page,
  }) => {
    const now = new Date('2026-01-10T12:00:00Z');
    await page.clock.install({ time: now });
    await page.clock.pauseAt(new Date(now.getTime() + 1000));
    await page.goto('/');
    await running(page, true);
    const link = page.locator('.reel-link');
    const advance = (ms: number) => page.clock.fastForward(ms);
    await advance(3000);
    await link.hover();
    await running(page, false);
    await advance(10000);
    await page.mouse.move(1, 1);
    await running(page, true);
    await advance(4999);
    await expect(link).toHaveAttribute('href', project(0));
    await advance(1);
    await expect(link).toHaveAttribute('href', project(1));
    await page.locator('.identity a').focus();
    await page.keyboard.press('Tab');
    await expect(link).toBeFocused();
    await running(page, false);
    await page.keyboard.press('ArrowLeft');
    await expect(link).toHaveAttribute('href', project(0));
    await expect(link).toBeFocused();
    await page.locator('.reel-playback').press('Enter');
    await page.locator('.bio').focus();
    await running(page, false);
    await advance(10000);
    await expect(link).toHaveAttribute('href', project(0));
    await page.locator('.reel-playback').press('Enter');
    await page.locator('.bio').focus();
    await running(page, true);
    await advance(8000);
    await expect(link).toHaveAttribute('href', project(1));
  });

  test('hidden documents and offscreen cards do not rotate', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 720 });
    await page.goto('/');
    await running(page, true);
    for (const hidden of [true, false]) {
      await page.evaluate((h) => {
        Object.defineProperty(document, 'hidden', { value: h, configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));
      }, hidden);
      await running(page, !hidden);
    }
    await page.setViewportSize({ width: 375, height: 315 });
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await running(page, false);
    await page.locator('.reel').scrollIntoViewIfNeeded();
    await running(page, true);
  });

  test('reduced motion keeps manual controls, project URLs, theme and grid stable', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/ru');
    const reel = page.locator('.reel');
    await expect(reel).toHaveAttribute('data-reduced', 'true');
    await expect(reel.getByRole('button')).toHaveCount(2);
    await running(page, false);
    await page.evaluate(() => document.fonts.ready);
    const boxes = () =>
      page
        .locator('.mosaic .tile, .identity, header')
        .evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().toJSON()));
    for (const width of [320, 375, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const before = await boxes();
      for (let i = 1; i <= entries.length; i++) {
        await reel.getByRole('button', { name: 'Следующий проект' }).click();
        const item = entries[i % entries.length];
        await expect(reel.locator('a')).toHaveAttribute(
          'href',
          '/ru' + project(i % entries.length),
        );
        await expect(reel.locator('a h2')).toHaveText(item.ru.title);
        await expect(reel.locator('.reel-slide')).toHaveCount(1);
        await expect(reel.locator('img')).toHaveCount(Number(!!item.cover));
        if (!item.cover) await expect(reel.locator('.reel-art > svg')).toBeVisible();
        expect(await boxes()).toEqual(before);
      }
    }
    await page.locator('input[value=dark]').check();
    await page.locator('.language-link').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(reel.getByRole('button', { name: 'Next project' })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('touch swipes cannot open a case and the next tap follows the active slide', async ({
    browser,
    baseURL,
  }) => {
    const page = await browser.newPage({
      hasTouch: true,
      viewport: { width: 375, height: 812 },
      baseURL,
    });
    try {
      await page.goto('/');
      await running(page, true);
      const link = page.locator('.reel-link');
      const { x, y, width, height } = (await link.boundingBox())!;
      const client = await page.context().newCDPSession(page);
      for (const [type, ratio] of [
        ['touchStart', 0.85],
        ['touchMove', 0.55],
        ['touchMove', 0.15],
        ['touchEnd', 0],
      ] as const) {
        // Space out the samples so Chromium does not treat the swipe as a fling.
        if (type !== 'touchStart') await page.waitForTimeout(100);
        await client.send('Input.dispatchTouchEvent', {
          type,
          touchPoints: ratio ? [{ x: x + width * ratio, y: y + height / 2 }] : [],
        });
      }
      await expect(link).toHaveAttribute('href', project(1));
      await expect(page.locator('[data-leaving]')).toHaveCount(0);
      await expect(page).toHaveURL('/');
      await link.tap();
      await expect(page).toHaveURL(project(1));
    } finally {
      await page.close();
    }
  });

  if (entries[0].cover)
    test('only the initial cover is mounted and its failure preserves navigation', async ({
      page,
    }) => {
      const covers: string[] = [];
      await page.route('**/_next/image?*', async (route) => {
        covers.push(route.request().url());
        await route.abort();
      });
      await page.goto('/');
      const reel = page.locator('.reel');
      await expect(reel.locator('.media-frame')).toHaveAttribute('data-phase', 'error');
      await expect(reel.locator('.reel-art > svg')).toBeVisible();
      expect(new Set(covers).size).toBe(1);
      await expect(reel.locator('img')).toHaveCount(1);
      await reel.locator('a').click();
      await expect(page).toHaveURL(project(0));
    });
}
