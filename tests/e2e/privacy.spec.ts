import { test, expect } from '@playwright/test';
import { AxeBuilder } from '@axe-core/playwright';
import { approvedOrigins } from '../../src/lib/env/public';
import { noticesVisible, noticesPublished } from './catalog';

const firstPath = noticesVisible ? '/privacy' : '/about';
const secondPath = noticesVisible ? '/cookies' : '/work';

test('rejects unsolicited resets and expires only the language cookie', async ({
  baseURL,
  request,
}) => {
  expect(
    (
      await request.post('/api/preferences', {
        headers: { Origin: 'https://example.org', 'x-reset-preferences': '1' },
      })
    ).status(),
  ).toBe(403);
  expect((await request.post('/api/preferences', { headers: { Origin: baseURL! } })).status()).toBe(
    403,
  );
  const response = await request.post('/api/preferences', {
    headers: { Origin: baseURL!, 'x-reset-preferences': '1' },
  });
  expect(response.status()).toBe(204);
  expect(response.headers()['set-cookie']).toMatch(/^portfolio-locale=;.*Max-Age=0/i);
});

test('confirmed reset on Cookies clears just the three application preferences', async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(!noticesVisible, 'The Cookies page is gated in this build.');
  await context.addCookies(
    ['portfolio-locale', 'unrelated'].map((name) => ({
      url: baseURL!,
      name,
      value: 'ru',
      httpOnly: true,
    })),
  );
  await page.goto('/ru' + secondPath);
  await page.locator('input[value=dark]').check();
  const trigger = page.locator('.preferences-button');
  await trigger.press('Enter');
  const dialog = page.locator('.preferences');
  await expect(dialog).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.evaluate(() => {
    sessionStorage.setItem('vb-assembled', '1');
    sessionStorage.setItem('keep', 'yes');
    localStorage.setItem('keep', 'yes');
  });
  await dialog.getByText('Сбросить настройки').click();
  await expect(dialog.getByRole('status')).toContainText('сброшены');
  expect((await context.cookies()).map((c) => c.name)).toEqual(['unrelated']);
  expect(
    await page.evaluate(() => [
      localStorage.getItem('portfolio-theme'),
      sessionStorage.getItem('vb-assembled'),
      localStorage.getItem('keep'),
      sessionStorage.getItem('keep'),
    ]),
  ).toEqual([null, null, 'yes', 'yes']);
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  await page.goto(firstPath);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.locator('.language-link').click();
  await expect(page).toHaveURL('/ru' + firstPath);
  expect((await context.cookies()).find((c) => c.name === 'portfolio-locale')?.httpOnly).toBe(true);
});
for (const prefix of ['', '/ru'])
  test('page and dialog reflow and keyboard ' + (prefix || 'en'), async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const path of [firstPath, secondPath]) {
      await page.goto(prefix + path);
      const trigger = page.locator('.legal-page .preferences-button');
      const cookies = noticesVisible && path === secondPath;
      await expect(trigger).toHaveCount(cookies ? 1 : 0);
      await expect(
        page.locator(
          'footer .preferences-button, footer a[href="/third-party-notices.txt"], header .preferences-button, header dialog',
        ),
      ).toHaveCount(0);
      const links = page.locator('footer .legal-links a');
      await expect(links).toHaveCount(noticesVisible ? 2 : 0);
      if (noticesVisible) {
        await expect(links).toHaveText([prefix ? 'Конфиденциальность' : 'Privacy', 'Cookies']);
        await expect(links.first()).toHaveAttribute('href', prefix + '/privacy');
        await expect(links.last()).toHaveAttribute('href', prefix + '/cookies');
        if (noticesPublished) await expect(page.locator('.legal-page small')).toHaveCount(0);
        else
          await expect(page.locator('.legal-page small')).toContainText(
            prefix ? 'Черновик' : 'Draft',
          );
        if (path === secondPath) {
          await expect(page.locator('.storage-table tbody tr')).toHaveCount(3);
          await expect(page.getByRole('columnheader')).toHaveCount(2);
          await expect(page.getByRole('rowheader')).toHaveCount(3);
          await expect(page.getByRole('cell')).toHaveCount(3);
          if (!noticesPublished) {
            await expect(page.getByRole('columnheader')).toHaveText(
              prefix ? ['Назначение', 'Срок хранения'] : ['Purpose', 'Retention'],
            );
            await expect(page.getByRole('cell').first()).toHaveText(
              prefix ? 'До 365 дней' : 'Up to 365 days',
            );
          }
        } else {
          const email = page.locator('.legal-page a[href^="mailto:"]');
          await expect(email).toHaveCount(1);
          await expect(email).toHaveAttribute('href', 'mailto:' + (await email.innerText()));
          if (!noticesPublished) await expect(email).toHaveText('viktor.belevtsev@pm.me');
        }
      } else {
        await expect(page.locator('.legal-links, .legal-page')).toHaveCount(0);
      }
      for (const width of [320, 375, 768, 1024, 1440]) {
        await page.setViewportSize({ width, height: 800 });
        for (const percent of [100, 200]) {
          await page.evaluate((n) => (document.documentElement.style.fontSize = n + '%'), percent);
          if (cookies) {
            const button = (await trigger.boundingBox())!;
            const policy = (await page.locator('.legal-page > a').boundingBox())!;
            expect(policy.y - button.y - button.height).toBeGreaterThanOrEqual(
              (24 * percent) / 100 - 1,
            );
          }
          if (noticesVisible)
            expect(
              await links.evaluateAll((nodes) =>
                nodes.every((link) => {
                  const box = link.getBoundingClientRect();
                  const parent = link.closest('footer')!.getBoundingClientRect();
                  return (
                    box.width >= 44 &&
                    box.height >= 44 &&
                    box.left >= parent.left &&
                    box.right <= parent.right &&
                    // Firefox can round coincident DOMRect edges differently at high zoom.
                    box.bottom <= parent.bottom + 0.001 &&
                    link.scrollWidth <= link.clientWidth + 1
                  );
                }),
              ),
            ).toBe(true);
          expect(
            await page.evaluate(() => document.documentElement.scrollWidth),
          ).toBeLessThanOrEqual(width);
        }
        await page.evaluate(() => (document.documentElement.style.fontSize = ''));
      }
      const scan = async () => {
        const { violations } = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
          .analyze();
        expect(violations.map((v) => [v.id, v.nodes[0].target])).toEqual([]);
      };
      await scan();
      if (!cookies) continue;
      await expect(trigger).toHaveAttribute('aria-haspopup', 'dialog');
      await page.setViewportSize({ width: 320, height: 680 });
      await page.locator('.theme-picker input:checked').press('Tab');
      await expect(trigger).toBeFocused();
      await expect(trigger).toHaveCSS('outline-style', 'solid');
      await trigger.press('Enter');
      const dialog = page.locator('dialog.preferences');
      await expect(dialog).toHaveCSS('animation-name', 'none');
      await expect(dialog.getByRole('link')).toHaveCount(0);
      expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
      await scan();
      for (let i = 0; i < 9; i++) {
        await page.keyboard.press('Tab');
        expect(
          await page.evaluate(
            () =>
              document.activeElement === document.body ||
              !!document.activeElement?.closest('.preferences'),
          ),
        ).toBe(true);
      }
      await page.keyboard.press('Escape');
      await expect(trigger).toBeFocused();
    }
  });
test('manual choices survive a new page and reset restores browser negotiation', async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({ baseURL, locale: 'ru-RU', colorScheme: 'dark' });
  try {
    const first = await context.newPage();
    await first.goto(firstPath);
    await expect(first).toHaveURL('/ru' + firstPath);
    expect(await context.cookies()).toHaveLength(0);
    await first.locator('input[value="light"]').check();
    await first.locator('.language-link').click();
    await expect(first.locator('html')).toHaveAttribute('lang', 'en');
    await first.close();

    const returning = await context.newPage();
    await returning.goto(secondPath);
    await expect(returning).toHaveURL(secondPath);
    await expect(returning.locator('html')).toHaveAttribute('data-theme', 'light');
    expect(await context.cookies()).toMatchObject([
      { name: 'portfolio-locale', value: 'en', httpOnly: true, sameSite: 'Lax', path: '/' },
    ]);
    expect(await returning.evaluate(() => localStorage.getItem('portfolio-theme'))).toBe('light');
    await returning.goto('/ru' + firstPath);
    await expect(returning.locator('html')).toHaveAttribute('lang', 'ru');
    expect((await context.cookies())[0].value).toBe('en');

    if (!noticesVisible) {
      await expect(returning.locator('.preferences-button')).toHaveCount(0);
      return;
    }
    await returning.goto('/ru/cookies');
    await returning.locator('.preferences-button').click();
    await returning.getByRole('dialog').getByRole('button', { name: 'Сбросить настройки' }).click();
    await expect(returning.locator('dialog [role=status]')).toContainText('сброшены');
    await expect(returning.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(returning).toHaveURL('/ru/cookies');
    expect(await context.cookies()).toHaveLength(0);
    expect(await returning.evaluate(() => localStorage.getItem('portfolio-theme'))).toBeNull();
    await returning.goto(secondPath);
    await expect(returning).toHaveURL('/ru' + secondPath);
    await expect(returning.locator('html')).toHaveAttribute('data-theme', 'dark');
  } finally {
    await context.close();
  }
});

test('explicit routes work when cookies and storage are unavailable', async ({
  browser,
  request,
  baseURL,
}) => {
  const context = await browser.newContext({ locale: 'ru-RU', baseURL });
  const page = await context.newPage();
  await page.addInitScript(() => {
    for (const key of ['localStorage', 'sessionStorage'])
      Object.defineProperty(window, key, {
        get() {
          throw new DOMException('Denied', 'SecurityError');
        },
      });
  });
  await page.route('**/*set-locale*', async (route) => {
    // A separate HTTP context receives the cookie. Only the redirect reaches the document.
    const response = await request.get(route.request().url(), {
      maxRedirects: 0,
      headers: {
        'accept-language': 'ru',
        'sec-fetch-mode': 'navigate',
        'sec-fetch-site': 'same-origin',
      },
    });
    expect(response.status()).toBe(303);
    await route.fulfill({ status: 303, headers: { location: response.headers().location } });
  });
  await page.goto(secondPath);
  await expect(page).toHaveURL('/ru' + secondPath);
  await page.locator('.language-link').click();
  await expect(page).toHaveURL('/en' + secondPath);
  await expect(page.locator('h1')).toHaveText(noticesVisible ? 'Cookie policy' : 'Work');
  expect(await context.cookies()).toHaveLength(0);
  await context.close();
});

test('only released notices can appear in discovery, drafts require local review', async ({
  request,
}) => {
  const sitemap = await (await request.get('/sitemap.xml')).text();
  const discoverable =
    noticesPublished &&
    process.env.VERCEL_ENV === 'production' &&
    approvedOrigins.includes(
      new URL(process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost').origin,
    );
  expect(sitemap.match(/<loc>[^<]+\/(privacy|cookies)<\/loc>/g) ?? []).toHaveLength(
    discoverable ? 4 : 0,
  );
  if (!discoverable) expect(sitemap).not.toMatch(/\/(privacy|cookies)(?:<|")/);
  for (const prefix of ['', '/ru', '/en']) {
    for (const path of ['/privacy', '/cookies']) {
      const response = await request.get(prefix + path, { maxRedirects: noticesVisible ? 2 : 0 });
      expect(response.status()).toBe(noticesVisible ? 200 : 404);
      const html = await response.text();
      expect(html.includes('rel="canonical"')).toBe(discoverable);
      expect(html.includes('property="og:url"')).toBe(discoverable);
      if (noticesVisible) expect(html).toContain('legal-page');
      else
        expect(html).not.toMatch(
          /legal-page|Draft for review|Черновик для проверки|Cookie policy|Privacy policy/,
        );
    }
  }
});
