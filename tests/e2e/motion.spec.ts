import { test, expect } from '@playwright/test';

const mediaRequest = /\/(?:_next\/image\?|images\/viktor-[\w-]+\.webp$)/;

for (const lang of ['en', 'ru']) {
  const path = lang === 'en' ? '/' : '/ru';
  for (const reduced of [false, true]) {
    test(
      lang + ' pending portrait is nonblocking, stable and respects motion ' + reduced,
      async ({ page }) => {
        await page.emulateMedia({
          reducedMotion: reduced ? 'reduce' : 'no-preference',
          colorScheme: lang === 'ru' ? 'dark' : 'light',
        });
        const gate = Promise.withResolvers<void>();
        await page.route(mediaRequest, async (route) => {
          await gate.promise;
          await route.continue();
        });
        try {
          await page.goto(path, { waitUntil: 'domcontentloaded' });
          const frame = page.locator('.portrait .media-frame');
          const image = frame.locator('img');
          const status = frame.locator('.media-skeleton');
          await expect(page.locator('h1')).toBeVisible();
          await expect(status).toBeVisible();
          await expect(status).toHaveAttribute('aria-hidden', 'true');
          await expect(status).toHaveCSS('pointer-events', 'none');
          await expect(image).toHaveAttribute('aria-busy', 'true');
          await expect(status.locator('.vb-assembly')).toHaveCount(reduced ? 0 : 1);
          if (reduced)
            expect(
              await status.evaluate((el) => getComputedStyle(el, '::before').animationName),
            ).toBe('none');
          else await expect(status.locator('svg').first()).toHaveCSS('animation-name', 'assemble');
          await page.locator('.ui-skip').press('Enter');
          await page.keyboard.press('Tab');
          await expect(page.locator('.identity a')).toBeFocused();
          const box = await frame.boundingBox();
          gate.resolve();
          await expect(status).toHaveCount(0);
          await expect(image).toHaveCSS('animation-name', 'none');
          await expect(image).toHaveCSS('opacity', '1');
          await expect(image).not.toHaveAttribute('aria-busy');
          expect(await frame.boundingBox()).toEqual(box);
        } finally {
          gate.resolve();
        }
      },
    );
    test(lang + ' normal and reduced states across widths ' + reduced, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' });
      await page.goto(path);
      const stack = page.locator('.stack');
      for (const mode of ['light', 'dark', 'system']) {
        await page.locator('input[value="' + mode + '"]').check();
        for (const width of [320, 375, 768, 1024, 1440]) {
          await page.setViewportSize({ width, height: 812 });
          await expect(stack).toHaveCSS('animation-name', reduced ? 'none' : 'tile-in');
          await expect(page.locator('.identity')).toHaveCSS('animation-name', 'none');
          await expect(page.locator('h1')).toBeVisible();
          await expect(page.locator('.portrait img')).toBeVisible();
          expect(
            await page.evaluate(() => document.documentElement.scrollWidth),
          ).toBeLessThanOrEqual(width);
        }
      }
      await expect(page.locator('.media-skeleton')).toHaveCount(0);
      await page.reload();
      await expect(page.locator('.media-frame').first()).toHaveAttribute('data-phase', 'idle');
      await expect(page.locator('.vb-assembly')).toHaveCount(0);
    });
  }
}

test('one assembly per tab, later pending image failure returns to alt text', async ({ page }) => {
  const gates = [Promise.withResolvers<void>(), Promise.withResolvers<void>()];
  let index = 0;
  await page.route(mediaRequest, async (route) => {
    const step = index;
    await gates[step].promise;
    if (step === 0) await route.continue();
    else await route.abort();
  });
  try {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.vb-assembly')).toBeVisible();
    gates[0].resolve();
    await expect(page.locator('.media-skeleton')).toHaveCount(0);
    index = 1;
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('.portrait .media-skeleton')).toBeVisible();
    for (const cover of await page.locator('.project-image:has(img), .reel-art:has(img)').all()) {
      await expect(cover.locator('.media-skeleton')).toBeVisible();
      await expect(cover.locator('img')).toHaveAttribute('aria-busy', 'true');
    }
    await expect(page.locator('.vb-assembly')).toHaveCount(0);
    gates[1].resolve();
    await expect(page.locator('.portrait .media-frame')).toHaveAttribute('data-phase', 'error');
    await expect(page.locator('.media-skeleton')).toHaveCount(0);
    await expect(page.locator('.portrait img')).toHaveAccessibleName(/Viktor/);
    await page.locator('.bio').click();
    await expect(page).toHaveURL('/about');
  } finally {
    for (const gate of gates) gate.resolve();
  }
});

for (const supported of [true, false]) {
  test(
    'keyboard navigation, history and scroll restoration with View Transitions ' + supported,
    async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 660 });
      if (!supported)
        await page.addInitScript(() => {
          Object.defineProperty(Document.prototype, 'startViewTransition', {
            value: undefined,
            configurable: true,
          });
        });
      await page.goto('/about');
      // Exercise the hydrated router. Finish layout before recording the history entry.
      await expect(page.locator('.theme-picker')).toBeEnabled();
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      await page.locator('.about-person a').focus();
      await page.evaluate(async () => {
        scrollTo(0, 200);
        await new Promise(requestAnimationFrame);
      });
      await expect.poll(() => page.evaluate(() => scrollY)).toBe(200);
      await page.keyboard.press('Enter');
      await expect(page).toHaveURL('/work');
      await expect(page.locator('h1')).toBeVisible();
      await page.evaluate(() => document.activeViewTransition?.finished);
      await page.keyboard.press('Tab');
      // Next dev inserts its own focusable launcher outside the application.
      if (await page.locator('[data-nextjs-dev-tools-button]:focus').count()) {
        await page.keyboard.press('Tab');
      }
      await expect(page.locator('.site-shell :focus-visible').first()).toHaveCSS(
        'outline-style',
        'solid',
      );
      await page.goBack();
      await expect(page).toHaveURL('/about');
      await expect(page.locator('.about-person')).toBeVisible();
      await page.evaluate(() => document.activeViewTransition?.finished);
      await expect.poll(() => page.evaluate(() => scrollY)).toBe(200);
      await page.goForward();
      await expect(page).toHaveURL('/work');
      await page.locator('.language-link').click();
      await expect(page).toHaveURL('/ru/work');
      await page.locator('footer a[href="#top"]').press('Enter');
      await expect(page.locator('#top')).toBeFocused();
      await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
    },
  );
}

for (const reduced of [false, true]) {
  test('no route snapshot, reduced motion ' + reduced, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' });
    await page.goto('/');
    await expect(page.locator('.theme-picker')).toBeEnabled();
    await page.evaluate(() => {
      document.addEventListener('animationstart', (event) => {
        if (event.pseudoElement.startsWith('::view-transition-new(route')) {
          document.documentElement.dataset.routeAnimation = event.animationName;
        }
      });
    });
    await page.locator('.bio').click();
    await expect(page).toHaveURL('/about');
    await expect(page.locator('h1')).toBeVisible();
    await page.evaluate(() => document.activeViewTransition?.finished);
    await expect(page.locator('html')).not.toHaveAttribute('data-route-animation');
  });
}

test('no JavaScript requires no overlay or loading control', async ({ browser, baseURL }) => {
  const p = await browser.newPage({
    baseURL,
    javaScriptEnabled: false,
    viewport: { width: 375, height: 812 },
  });
  try {
    await p.goto('/');
    await expect(p.locator('.media-skeleton,.vb-assembly')).toHaveCount(0);
    await expect(p.locator('.portrait img')).toBeVisible();
    await p.locator('.bio').click();
    await expect(p).toHaveURL('/about');
    await expect(p.locator('h1')).toBeVisible();
  } finally {
    await p.close();
  }
});

test('decoded portrait crossfades over the existing assembly without waiting for it', async ({
  page,
}) => {
  const gate = Promise.withResolvers<void>();
  await page.route(mediaRequest, async (route) => {
    await gate.promise;
    await route.continue();
  });
  const frame = page.locator('.portrait .media-frame');
  try {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(frame.locator('.vb-assembly')).toBeVisible();
    await frame.evaluate((el) => {
      // Freeze the assembly mid-flight. Resolving the image must not depend on animationend.
      for (const animation of el.querySelector('.vb-assembly')!.getAnimations({ subtree: true })) {
        animation.pause();
        animation.currentTime = 160;
      }
      el.addEventListener('animationstart', (event) => {
        if ((event as AnimationEvent).animationName !== 'fade-loader') return;
        for (const a of el.getAnimations({ subtree: true })) {
          if (
            a instanceof CSSAnimation &&
            ['fade-loader', 'settle-portrait'].includes(a.animationName)
          ) {
            a.pause();
            a.currentTime = 110;
          }
        }
      });
    });
    const bounds = await frame.boundingBox();
    gate.resolve();
    await expect(frame).toHaveAttribute('data-phase', 'crossfade');
    const overlay = frame.locator('.media-skeleton');
    await expect(overlay).toHaveCSS('animation-duration', '0.26s');
    // The phase attribute is committed before the browser dispatches animationstart.
    await expect
      .poll(() =>
        overlay.evaluate((el) =>
          el.getAnimations().some((a) => a.playState === 'paused' && a.currentTime === 110),
        ),
      )
      .toBe(true);
    const opacity = await overlay.evaluate((el) => Number(getComputedStyle(el).opacity));
    expect(opacity).toBeGreaterThan(0);
    expect(opacity).toBeLessThan(1);
    const img = frame.locator('img');
    await expect(img).toHaveCSS('opacity', '1');
    await expect(img).toHaveCSS('animation-name', 'settle-portrait');
    expect(await img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(
      true,
    );
    expect(await frame.boundingBox()).toEqual(bounds);
    await frame.evaluate((el) => el.getAnimations({ subtree: true }).forEach((a) => a.play()));
    await expect(overlay).toHaveCount(0);
    await expect(frame).toHaveAttribute('data-phase', 'idle');
    expect(await frame.boundingBox()).toEqual(bounds);
  } finally {
    gate.resolve();
  }
});

test('warm portrait skips the loader and reveal entirely', async ({ page }) => {
  await page.goto('/');
  await page.locator('.portrait img').evaluate((el: HTMLImageElement) => el.decode());
  await page.addInitScript(() => {
    new MutationObserver((changes) => {
      if (
        changes.some((change) =>
          Array.from(change.addedNodes).some(
            (el) => el instanceof Element && el.matches('.media-skeleton'),
          ),
        )
      ) {
        document.documentElement.dataset.sawLoader = 'yes';
      }
    }).observe(document, { subtree: true, childList: true });
  });
  await page.reload();
  await expect(page.locator('.theme-picker')).toBeEnabled();
  await page.locator('.portrait img').evaluate((el: HTMLImageElement) => el.decode());
  await expect(page.locator('.portrait .media-frame')).toHaveAttribute('data-phase', 'idle');
  await expect(page.locator('html')).not.toHaveAttribute('data-saw-loader');
});

test('leaving during the portrait request does not block navigation or leave an overlay', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const gate = Promise.withResolvers<void>();
  await page.route(mediaRequest, async (route) => {
    await gate.promise;
    await route.abort('aborted');
  });
  try {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.vb-assembly')).toBeVisible();
    await page.locator('.identity a').click();
    await expect(page).toHaveURL('/work');
    gate.resolve();
    await expect(page.locator('.vb-assembly')).toHaveCount(0);
    await expect(page.locator('h1')).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    gate.resolve();
  }
});

test.describe('mobile language changes after returning to the top', () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true });
  for (const reducedMotion of ['reduce', 'no-preference'] as const) {
    test(
      reducedMotion + ' preserves the query without refocusing the whole banner',
      async ({ page }) => {
        const errors: string[] = [];
        page.on('pageerror', (error) => errors.push(error.message));
        await page.emulateMedia({ reducedMotion });
        await page.goto('/ru/about?tag=a&tag=b');
        await page.locator('footer a[href="#top"]').tap();
        await expect(page.locator('#top')).not.toBeFocused();
        await expect(page).toHaveURL('/ru/about?tag=a&tag=b');
        await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
        const language = page.locator('.language-link');
        await expect(language).toHaveAttribute('href', '/en/about?set-locale=en&tag=a&tag=b');
        await language.tap();
        await expect(page).toHaveURL('/about?tag=a&tag=b');
        await page.waitForLoadState('load');
        await expect(page.locator('.theme-picker')).toBeEnabled();
        await expect(page.locator('html')).toHaveAttribute('lang', 'en');
        await expect(page.getByRole('banner')).not.toBeFocused();
        await page.keyboard.press('Tab');
        if (await page.locator('[data-nextjs-dev-tools-button]:focus').count())
          await page.keyboard.press('Tab');
        await expect(page.locator('.ui-skip')).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(page.locator('#content')).toBeFocused();
        await expect(language).toHaveAttribute(
          'href',
          '/ru/about?set-locale=ru&tag=a&tag=b#content',
        );
        // Traverse the actual keyboard order instead of forcing focus between fragment jumps.
        const top = page.locator('footer a[href="#top"]');
        for (let i = 0; i < 12 && !(await top.evaluate((el) => el.matches(':focus'))); i++) {
          await page.keyboard.press('Tab');
        }
        await expect(top).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(page.locator('.site-brand')).toBeFocused();
        await expect(page.locator('.site-brand')).toHaveCSS('outline-style', 'solid');
        for (const selector of ['.site-toggle', '.language-link']) {
          await page.keyboard.press('Tab');
          await expect(page.locator(selector)).toBeFocused();
        }
        await expect(language).toHaveAttribute('href', '/ru/about?set-locale=ru&tag=a&tag=b');
        await page.keyboard.press('Enter');
        await expect(page).toHaveURL('/ru/about?tag=a&tag=b');
        await expect(page.locator('.theme-picker')).toBeEnabled();
        await expect(page.getByRole('banner')).not.toBeFocused();
        expect(errors).toEqual([]);
      },
    );
  }
});

test('document and portrait introductions dismiss even with a cached photo', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  await page.reload();
  for (const selector of ['.site-intro', '.portrait-intro']) {
    const layer = page.locator(selector);
    const parts = layer.locator('.intro-mark > svg');
    await expect(parts).toHaveCount(3);
    for (const part of await parts.all()) {
      await expect(part).toHaveCSS('animation-name', 'assemble');
    }
    await expect(layer).toHaveCSS('animation-name', 'intro-out');
    await expect(layer).toHaveCSS('pointer-events', 'none');
    await expect(layer).toBeHidden();
  }
  await expect(page.locator('.portrait img')).toBeVisible();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await expect(page.locator('.site-intro')).toHaveCSS('display', 'none');
  await expect(page.locator('.portrait-intro')).toHaveCSS('display', 'none');
});

test('route progress follows the navigation and ignores fragment jumps', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.site-intro')).toBeHidden();
  const bar = page.locator('.route-progress');
  await expect(bar).toHaveCSS('pointer-events', 'none');
  await expect(page.locator('footer a[href="#top"]')).toHaveCount(0);
  await page.locator('.ui-skip').press('Enter');
  await expect(page.locator('#content')).toBeFocused();
  await expect(bar).not.toHaveAttribute('data-phase');
  await bar.evaluate((node) => {
    new MutationObserver((changes, observer) => {
      if (changes.some((change) => change.oldValue === 'pending')) {
        node.setAttribute('data-observed', 'true');
        observer.disconnect();
      }
    }).observe(node, { attributeFilter: ['data-phase'], attributeOldValue: true });
  });
  await page.locator('.bio').click();
  await expect(page).toHaveURL('/about');
  await expect(bar).toHaveAttribute('data-observed', 'true');
  await expect(bar).not.toHaveAttribute('data-phase');
  await expect(bar).toHaveCSS('opacity', '0');
});
