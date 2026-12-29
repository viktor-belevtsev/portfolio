import sharp from 'sharp';
import { expect, test } from '@playwright/test';
import { AxeBuilder } from '@axe-core/playwright';
import { profile, expectedRobots } from './catalog';

const stories = profile?.story;
const siteStack = profile?.siteStack;

for (const lang of ['en', 'ru'] as const) {
  const ru = lang === 'ru';
  const prefix = ru ? '/ru' : '';
  const name = ru ? 'Виктор Белёвцев' : 'Viktor Belevtsev';
  const story = stories?.[lang];
  test(lang + ' identity, contact targets and keyboard access', async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const path of ['/about', '', '/work', '/missing']) {
      await page.goto(prefix + path || '/');
      await expect(page.locator('.site-brand')).toHaveAccessibleName(name);
      await expect(page.locator('#contact .contact-actions a')).toHaveCount(3);
      await page.locator('header a[href="' + prefix + '/contact"]').press('Enter');
      await expect(page).toHaveURL(prefix + '/contact');
      const actions = page.locator('main .contact-actions a');
      await expect(actions).toHaveCount(3);
      await page.locator('main').focus();
      for (const [i, url] of [
        'mailto:viktor.belevtsev@pm.me',
        'https://t.me/viktorbelevtsev',
        'https://github.com/viktor-belevtsev',
      ].entries()) {
        const link = actions.nth(i);
        await page.keyboard.press('Tab');
        await expect(link).toBeFocused();
        await expect(link).toHaveCSS('outline-style', 'solid');
        await expect(link).toHaveCSS('transition-duration', /^0s(, 0s)*$/);
        await expect(link).toHaveAttribute('href', url);
        await expect(link).toHaveAccessibleName(
          [/viktor\.belevtsev@pm\.me/, 'Telegram', 'GitHub'][i],
        );
        if (i) await expect(link).toHaveAttribute('rel', 'noreferrer');
      }
    }
  });

  for (const mode of ['light', 'dark'] as const)
    test(
      lang + ' ' + mode + ' localized biography, tools and responsive portrait',
      async ({ page }) => {
        if (!story || !siteStack) throw new Error('Missing reviewed story or portfolio stack');
        await page.goto(prefix || '/');
        await page.locator('input[value="' + mode + '"]').check();
        await expect(page.locator('.identity-intro p')).toHaveText(story.intro);
        await expect(page.locator('meta[name=description]')).toHaveAttribute(
          'content',
          story.intro,
        );
        await expect(page.locator('.site-stack li span')).toHaveText(siteStack.slice(0, 6));
        await page.locator('.bio').click();
        await expect(page.locator('html')).toHaveAttribute('data-theme', mode);
        await expect(page.locator('.about-person')).toContainText(name);
        await expect(page.locator('.about-person')).toContainText(story.arrangement);
        await expect(page.locator('.about-story p')).toHaveText(story.bio);
        await expect(page.locator('.about-next p')).toHaveText(story.next);
        await expect(page.locator('.about-tools h2')).toHaveText(ru ? 'Стек сайта' : 'Site stack');
        await expect(page.locator('.stack-list li span')).toHaveText(siteStack);
        await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
          'content',
          (ru ? 'Обо мне' : 'About') + ' — ' + name,
        );
        await expect(page.locator('meta[name=description]')).toHaveAttribute(
          'content',
          story.bio[0],
        );
        await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', expectedRobots);
        for (const width of [320, 375, 768, 1024, 1440]) {
          await page.setViewportSize({ width, height: 900 });
          const img = page.locator('.about-person img');
          await expect(img).toHaveAccessibleName((ru ? 'Портрет — ' : 'Portrait of ') + name);
          const sources = page.locator('.about-person picture source');
          await expect(sources).toHaveCount(2);
          await expect(sources.first()).toHaveAttribute('type', 'image/avif');
          await expect(sources.first()).toHaveAttribute('sizes', /vw/);
          await expect(sources.last()).toHaveAttribute(
            'sizes',
            (await sources.first().getAttribute('sizes'))!,
          );
          await expect(sources.last()).toHaveAttribute('srcset', /\.webp /);
          await expect
            .poll(() =>
              img.evaluate(async (el) => {
                try {
                  await (el as HTMLImageElement).decode();
                  return true;
                } catch {
                  return false;
                }
              }),
            )
            .toBe(true);
          for (const scale of ['200%', '100%']) {
            await page.evaluate((v) => {
              document.documentElement.style.fontSize = v;
            }, scale);
            expect(
              await page.evaluate(() => document.documentElement.scrollWidth),
            ).toBeLessThanOrEqual(width);
          }
          if ([320, 768, 1440].includes(width)) {
            const { violations } = await new AxeBuilder({ page })
              .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
              .analyze();
            expect(violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([]);
          }
        }
        await page.locator('.language-link').click();
        await expect(page.locator('.site-brand')).toHaveAccessibleName(
          ru ? 'Viktor Belevtsev' : 'Виктор Белёвцев',
        );
        await expect(page.locator('html')).toHaveAttribute('data-theme', mode);
      },
    );
}

for (const [path, selector, portrait] of [
  ['/', '.portrait img', profile?.portrait],
  ['/about', '.about-person img', profile?.aboutPortrait],
] as const)
  test('reserves the portrait space before decoding ' + path, async ({ page }) => {
    if (!portrait) throw new Error('Missing approved portrait');
    const gate = Promise.withResolvers<void>();
    await page.route('**/images/viktor-*.{webp,avif}', async (route) => {
      await gate.promise;
      await route.continue();
    });
    try {
      await page.goto(path, { waitUntil: 'domcontentloaded' });
      await page.evaluate(() => document.fonts.ready);
      const img = page.locator(selector);
      await expect(img).toHaveAttribute('width', String(portrait.width));
      await expect(img).toHaveAttribute('height', String(portrait.height));
      const before = await img.boundingBox();
      expect(before?.height).toBeGreaterThan(0);
      gate.resolve();
      await img.evaluate((el) => (el as HTMLImageElement).decode());
      expect(await img.boundingBox()).toEqual(before);
    } finally {
      gate.resolve();
    }
  });

test('About recovers once with a responsive WebP on an AVIF decoding failure', async ({ page }) => {
  const requests: string[] = [];
  await page.route('**/images/viktor-2026-about-*', async (route) => {
    const path = new URL(route.request().url()).pathname;
    requests.push(path);
    if (path.endsWith('.avif')) await route.fulfill({ contentType: 'image/avif', body: 'invalid' });
    else await route.continue();
  });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/about');
  const img = page.locator('.about-person img');
  await expect
    .poll(() =>
      img.evaluate(
        (i: HTMLImageElement) => i.complete && i.naturalWidth > 0 && i.currentSrc.endsWith('.webp'),
      ),
    )
    .toBe(true);
  expect(requests).toEqual([
    '/images/viktor-2026-about-343.avif',
    '/images/viktor-2026-about-343.webp',
  ]);
  await expect(img).toHaveAccessibleName(/Viktor/);
  await expect(page.locator('.media-skeleton')).toHaveCount(0);
});

test('About ends the pending state if both portrait formats fail', async ({ page }) => {
  const gate = Promise.withResolvers<void>();
  const attempts: string[] = [];
  await page.route('**/images/viktor-2026-about*', async (route) => {
    attempts.push(new URL(route.request().url()).pathname);
    await gate.promise;
    await route.abort();
  });
  const frame = page.locator('.about-person .media-frame');
  try {
    await page.goto('/ru/about', { waitUntil: 'domcontentloaded' });
    await expect(frame.locator('img')).toHaveAttribute('aria-busy', 'true');
    const box = await frame.boundingBox();
    gate.resolve();
    await expect(frame).toHaveAttribute('data-phase', 'error');
    await expect(frame.locator('.media-skeleton')).toHaveCount(0);
    await expect(frame.locator('img')).not.toHaveAttribute('aria-busy');
    await expect(frame.locator('img')).toHaveAccessibleName(/Виктор Белёвцев/);
    expect(await frame.boundingBox()).toEqual(box);
    expect(attempts).toEqual([expect.stringMatching(/\.avif$/), expect.stringMatching(/\.webp$/)]);
    await page.locator('.about-person a').press('Enter');
    await expect(page).toHaveURL('/ru/work');
  } finally {
    gate.resolve();
  }
});

test.describe('native picture fallback', () => {
  test.use({
    javaScriptEnabled: false,
    deviceScaleFactor: 2,
    viewport: { width: 375, height: 812 },
  });
  test('an unsupported first source selects just the responsive WebP without script', async ({
    page,
  }) => {
    // Simulate an unknown MIME type, leaving real sizes and candidate URLs intact.
    await page.route('**/about', async (route) => {
      const response = await route.fetch();
      const body = (await response.text()).replace(
        'type="image/avif"',
        'type="image/x-unsupported"',
      );
      await route.fulfill({ response, body });
    });
    const requests: string[] = [];
    page.on('request', (req) => {
      if (req.url().includes('/images/viktor-')) requests.push(new URL(req.url()).pathname);
    });
    await page.goto('/about');
    await expect(page.locator('.about-person source').first()).toHaveAttribute(
      'type',
      'image/x-unsupported',
    );
    const src = await page.locator('.about-person img').evaluate(async (img: HTMLImageElement) => {
      await img.decode();
      return new URL(img.currentSrc).pathname;
    });
    expect(src).toBe('/images/viktor-2026-about-686.webp');
    expect(requests).toEqual([src]);
  });
});

for (const dpr of [1, 2, 3]) {
  test.describe('portrait delivery at DPR ' + dpr, () => {
    test.use({ deviceScaleFactor: dpr });
    for (const [width, height] of [
      [375, 812],
      [768, 1024],
      [1440, 900],
    ]) {
      test('one direct source covers each frame at ' + width, async ({ page }) => {
        await page.setViewportSize({ width, height });
        for (const [route, selector] of [
          ['/', '.portrait img'],
          ['/about', '.about-person img'],
        ] as const) {
          await page.goto(route);
          const { src, requests, box } = await page
            .locator(selector)
            .evaluate(async (img: HTMLImageElement) => {
              await document.fonts.ready;
              await img.decode();
              const requests = performance
                .getEntriesByType('resource')
                .map((entry) => decodeURIComponent(entry.name))
                .filter((name) => name.includes('/images/viktor-'));
              const { width, height } = img.getBoundingClientRect();
              return { src: img.currentSrc, requests, box: { width, height } };
            });
          expect(requests).toEqual([src]);
          const file = new URL(src).pathname;
          expect(file).toMatch(
            route === '/' ? /^\/images\/viktor-[\w-]+\.webp$/ : /^\/images\/viktor-[\w-]+\.avif$/,
          );
          const pixels = await sharp('public' + file).metadata();
          expect(pixels.width).toBeGreaterThanOrEqual(Math.ceil(box.width * dpr));
          expect(pixels.height).toBeGreaterThanOrEqual(Math.ceil(box.height * dpr));
        }
      });
    }
  });
}
