import { expect, test } from '@playwright/test';

test('negotiates on document entry without saving automatic choices or accepting cross-site writes', async ({
  request,
}) => {
  for (const [language, locale] of [
    ['en-US,en;q=0.8', 'en'],
    ['de,fr;q=0.7', 'en'],
    ['ru-UA;q=0.4,en;q=0.9', 'en'],
    ['fr-FR,ru-KZ;q=0.7,en-US;q=0.4', 'ru'],
    ['ru;q=0', 'en'],
  ]) {
    const res = await request.get('/about?tag=a&tag=b', {
      headers: { 'Accept-Language': language },
      maxRedirects: 1,
    });
    expect(res.status()).toBe(200);
    expect(res.url().endsWith((locale === 'en' ? '' : '/ru') + '/about?tag=a&tag=b')).toBe(true);
    expect(await res.text()).toContain('<html lang="' + locale + '">');
    expect(res.headers()['set-cookie']).toBeUndefined();
  }
  const speculative: Record<string, string>[] = [
    { 'Sec-Fetch-Site': 'cross-site', 'Sec-Fetch-Mode': 'navigate' },
    { 'Sec-Fetch-Site': 'same-origin', 'Sec-Fetch-Mode': 'navigate', 'Sec-Purpose': 'prefetch' },
  ];
  for (const headers of speculative) {
    const res = await request.get('/ru/about?set-locale=ru', { headers });
    expect(res.status()).toBe(200);
    expect(res.headers()['set-cookie']).toBeUndefined();
  }
  for (const path of [
    '/sitemap.xml',
    '/robots.txt',
    '/images/vb.svg',
    '/work/unpublished',
    '/de/about',
  ]) {
    const res = await request.get(path, { headers: { 'Accept-Language': 'ru' }, maxRedirects: 0 });
    expect(res.status()).toBe(path.startsWith('/work/') || path.startsWith('/de/') ? 404 : 200);
  }
});

for (const javaScriptEnabled of [true, false]) {
  test(
    'explicit routes, returning visitor and saved manual override with JS ' + javaScriptEnabled,
    async ({ browser, baseURL }) => {
      const context = await browser.newContext({ baseURL, locale: 'ru-RU', javaScriptEnabled });
      try {
        const page = await context.newPage();
        await page.goto('/work');
        await expect(page).toHaveURL('/ru/work');
        expect(await context.cookies()).toHaveLength(0);
        await page.goto('/en/about');
        await expect(page.locator('html')).toHaveAttribute('lang', 'en');
        await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute(
          'content',
          'en_US',
        );
        expect(await context.cookies()).toHaveLength(0);
        await page.goto('/ru/about');
        await page.locator('.language-link').click();
        await expect(page).toHaveURL('/about');
        await expect(page.locator('html')).toHaveAttribute('lang', 'en');
        expect(await context.cookies()).toMatchObject([
          { name: 'portfolio-locale', value: 'en', path: '/', httpOnly: true, sameSite: 'Lax' },
        ]);
        expect((await context.cookies())[0].expires).toBeGreaterThan(Date.now() / 1000);
        const returning = await context.newPage();
        await returning.goto('/work');
        await expect(returning).toHaveURL('/work');
        await returning.goto('/ru/work');
        await expect(returning.locator('html')).toHaveAttribute('lang', 'ru');
        await returning.goto('/');
        await expect(returning.locator('html')).toHaveAttribute('lang', 'en');
        await returning.locator('.language-link').press('Enter');
        await expect(returning).toHaveURL('/ru');
        expect(await context.cookies()).toMatchObject([{ name: 'portfolio-locale', value: 'ru' }]);
        await context.setExtraHTTPHeaders({ 'Accept-Language': 'en-GB' });
        await returning.goto('/about');
        await expect(returning).toHaveURL('/ru/about');
        await returning.goto('/en/work');
        await expect(returning.locator('html')).toHaveAttribute('lang', 'en');
        expect(await context.cookies()).toMatchObject([{ name: 'portfolio-locale', value: 'ru' }]);
      } finally {
        await context.close();
      }
    },
  );
}

test('back and forward preserve the selected document and query without toggling the cookie', async ({
  page,
  context,
}) => {
  await page.goto('/work?tag=one&tag=two#content');
  await expect(page.locator('.theme-picker')).toBeEnabled();
  await page.locator('.language-link').click();
  await expect(page).toHaveURL('/ru/work?tag=one&tag=two#content');
  await page.goBack();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page).toHaveURL('/en/work?tag=one&tag=two#content');
  await page.goForward();
  await expect(page).toHaveURL('/ru/work?tag=one&tag=two#content');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  expect(await context.cookies()).toMatchObject([{ name: 'portfolio-locale', value: 'ru' }]);
});

test('English remains reachable without storing the redirect cookie', async ({
  browser,
  baseURL,
  request,
}) => {
  const page = await browser.newPage({ baseURL, locale: 'ru-RU' });
  try {
    await page.goto('/about');
    await expect(page).toHaveURL('/ru/about');
    const href = await page.locator('.language-link').getAttribute('href');
    // Keep the 303 response in an isolated cookie jar. Follow its actual Location
    // in the original Russian browser, which never receives Set-Cookie.
    const response = await request.get(href!, {
      maxRedirects: 0,
      headers: {
        'Accept-Language': 'ru-RU',
        'Sec-Fetch-Site': 'same-origin',
        'Sec-Fetch-Mode': 'navigate',
      },
    });
    expect(response.status()).toBe(303);
    expect(response.headers()['set-cookie']).toContain('portfolio-locale=en');
    const result = await page.goto(response.headers().location);
    expect(result?.request().redirectedFrom()).toBeNull();
    await expect(page).toHaveURL('/en/about');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    expect(await page.context().cookies()).toHaveLength(0);
  } finally {
    await page.close();
  }
});
