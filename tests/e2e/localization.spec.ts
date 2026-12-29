import { expect, test } from '@playwright/test';
import { projects, published, noticesVisible } from './catalog';

const pages = [
  ['/', '/ru', 'Viktor Belevtsev — Frontend Developer', 'Виктор Белёвцев — Frontend-разработчик'],
  ['/work', '/ru/work', 'Work', 'Проекты'],
  ['/about', '/ru/about', 'About — Viktor Belevtsev', 'Обо мне — Виктор Белёвцев'],
  ...(noticesVisible
    ? ([
        [
          '/privacy',
          '/ru/privacy',
          'Privacy policy — Viktor Belevtsev',
          'Политика конфиденциальности — Виктор Белёвцев',
        ],
        [
          '/cookies',
          '/ru/cookies',
          'Cookie policy — Viktor Belevtsev',
          'Политика использования cookie — Виктор Белёвцев',
        ],
      ] as const)
    : []),
  ...published.map(
    ({ slug, en, ru }) => [`/work/${slug}`, `/ru/work/${slug}`, en.title, ru.title] as const,
  ),
] as const;

for (const [english, russian, enTitle, ruTitle] of pages) {
  test(`switches languages both ways on ${english}`, async ({ page, baseURL }) => {
    const suffix = '?tag=web&tag=ui&name=a%20b#content';
    const response = await page.goto(english + suffix);
    expect(response?.status()).toBe(200);
    await expect(page).toHaveTitle(
      english.startsWith('/work') ? enTitle + ' — Viktor Belevtsev' : enTitle,
    );
    await expect(page.getByRole('link', { name: 'Русский' })).toHaveAttribute(
      'href',
      russian + '?set-locale=ru&' + suffix.slice(1),
    );
    await page.getByRole('link', { name: 'Русский' }).click();
    await expect(page).toHaveURL(baseURL + russian + suffix);
    await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
    await expect(page).toHaveTitle(
      english.startsWith('/work') ? ruTitle + ' — Виктор Белёвцев' : ruTitle,
    );
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      english === '/'
        ? 'Привет, я Виктор.'
        : english === '/about'
          ? 'Мне всегда нравилось создавать.'
          : english.startsWith('/work')
            ? ruTitle
            : ruTitle.split(' — ')[0],
    );
    await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute('content', 'ru_RU');
    const detail = published.find((p) => english === '/work/' + p.slug);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      'content',
      detail?.ru.summary ?? /[а-я]/i,
    );
    await expect(page.getByRole('link', { name: 'English' })).toHaveAttribute(
      'href',
      '/en' + (english === '/' ? '' : english) + '?set-locale=en&' + suffix.slice(1),
    );
    await page.getByRole('link', { name: 'English' }).press('Enter');
    await expect(page).toHaveURL(baseURL + english + suffix);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      english === '/'
        ? "Hi, I'm Viktor."
        : english === '/about'
          ? "I've always enjoyed building things."
          : english.startsWith('/work')
            ? enTitle
            : enTitle.split(' — ')[0],
    );
    await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute('content', 'en_US');
    if (detail)
      await expect(page.locator('meta[name="description"]')).toHaveAttribute(
        'content',
        detail.en.summary,
      );
  });
}

test('negotiates on first entry to every published route and ignores legacy cookies', async ({
  request,
}) => {
  for (const [path, russian] of pages) {
    const response = await request.get(path, {
      headers: { 'Accept-Language': 'ru-RU,ru;q=0.9', Cookie: 'NEXT_LOCALE=en' },
      maxRedirects: 0,
    });
    expect(response.status()).toBe(307);
    expect(new URL(response.headers().location, response.url()).pathname).toBe(russian);
    expect(response.headers()['cache-control']).toContain('no-store');
    expect(response.headers()['cache-control']).toContain('private');
    const vary = response.headers().vary.toLowerCase().split(/,\s*/);
    expect(vary).toEqual(expect.arrayContaining(['accept-language', 'cookie']));
    expect(response.headers()['set-cookie']).toBeUndefined();
  }
});

test('canonicalizes the explicit English prefix once and keeps the query', async ({ page }) => {
  await page.goto('/en/work?tag=web');
  await expect(page).toHaveURL('/work?tag=web');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test('keeps the locale during client-side navigation', async ({ page }) => {
  await page.goto('/ru');
  await page.getByRole('navigation').getByRole('link', { name: 'Проекты' }).click();
  await expect(page).toHaveURL('/ru/work');
  if (published.length) {
    await page.locator('main li a').first().click();
    await expect(page).toHaveURL(/\/ru\/work\/[a-z0-9-]+$/);
  }
  await page.getByRole('navigation').getByRole('link', { name: 'Обо мне', exact: true }).click();
  await expect(page).toHaveURL('/ru/about');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Мне всегда нравилось создавать.',
  );
});

for (const locale of ['en', 'ru'] as const) {
  const path = locale === 'en' ? '/work' : '/ru/work';
  test(`renders only published links or an empty state at ${path}`, async ({ page }) => {
    await page.goto(path);
    const links = page.locator('main li a');
    await expect(links).toHaveCount(published.length);
    if (!published.length) {
      await expect(
        page.getByText(
          locale === 'en'
            ? 'No projects have been published yet.'
            : 'Опубликованных проектов пока нет.',
        ),
      ).toBeVisible();
    }
    for (const item of published) {
      const url = path + '/' + item.slug;
      await expect(page.locator(`main a[href="${url}"]`)).toHaveText(item[locale].title);
    }
  });
}

test('serves translated HTML and navigation without JavaScript', async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL, javaScriptEnabled: false });
  try {
    await page.goto('/ru/work');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Проекты');
    await page.getByRole('link', { name: 'English' }).click();
    await expect(page).toHaveURL('/work');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Work');
  } finally {
    await page.close();
  }
});

for (const path of [
  '/fr',
  '/de/work',
  '/unknown/page',
  '/work/missing',
  '/ru/unknown',
  '/ru/work/missing',
  '/ru/about/extra',
  '/ru/unknown.txt',
  '/404',
  '/ru/404',
  ...['example', ...projects.filter((p) => p.status === 'draft').map((p) => p.slug)]
    .filter((slug) => !published.some((p) => p.slug === slug))
    .flatMap((slug) => ['/work/' + slug, '/ru/work/' + slug]),
]) {
  test(`returns a localized HTTP 404 at ${path}`, async ({ page }) => {
    const ru = path.startsWith('/ru/');
    const response = await page.goto(path);
    expect(response?.status()).toBe(404);
    // Catch the empty pre-hydration error document in vercel/next.js#99287.
    const html = await response!.text();
    expect(html).toContain(ru ? '<html lang="ru">' : '<html lang="en">');
    expect(html).toMatch(ru ? /<h1[^>]*>Страница не найдена/ : /<h1[^>]*>Page not found/);
    await expect(page).toHaveURL(path);
    await expect(page.locator('html')).toHaveAttribute('lang', ru ? 'ru' : 'en');
    await expect(page.getByRole('heading')).toHaveText(
      ru ? 'Страница не найдена' : 'Page not found',
    );
    await expect(page).toHaveTitle(ru ? 'Страница не найдена' : 'Page not found');
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
    await expect(page.getByRole('link', { name: ru ? 'Проекты' : 'Work' })).toHaveAttribute(
      'href',
      ru ? '/ru/work' : '/work',
    );
  });
}
