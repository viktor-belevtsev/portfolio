import { test, expect } from '@playwright/test';
import { approvedOrigins } from '../../src/lib/env/public';
import { localProfile } from '../../src/lib/content/profile';
import {
  profile,
  published,
  projects,
  noticesVisible,
  expectedRobots,
  expectIndexing,
} from './catalog';

const site = process.env.NEXT_PUBLIC_SITE_URL && new URL(process.env.NEXT_PUBLIC_SITE_URL).origin;
const origin =
  site && process.env.VERCEL_ENV === 'production' && approvedOrigins.includes(site)
    ? site
    : undefined;
const paths = [
  '',
  ...(noticesVisible ? ['/privacy', '/cookies'] : []),
  '/about',
  '/contact',
  '/work',
  ...published.map((p) => '/work/' + p.slug),
];

test.describe('server-rendered discovery', () => {
  test.use({ javaScriptEnabled: false });

  test('localized metadata, structured data and real link targets', async ({ page, baseURL }) => {
    const titles = new Set<string>();
    const descriptions = new Set<string>();
    for (const locale of ['en', 'ru'] as const) {
      const owner = localProfile(profile, locale);
      for (const path of paths) {
        const route = (locale === 'en' ? '' : '/ru') + path || '/';
        const response = await page.goto(route + '?test=1');
        expect(response?.status()).toBe(200);
        expect(response?.headers().link ?? '').not.toContain('hreflang');
        await expect(page.locator('html')).toHaveAttribute('lang', locale);
        await expect(page.locator('h1')).toHaveCount(1);
        await expect(page.locator('a[href="/third-party-notices.txt"]')).toHaveCount(0);
        const canonical = page.locator('link[rel="canonical"]');
        const alternates = page.locator('link[hreflang]');
        if (origin) {
          await expect(canonical).toHaveAttribute('href', origin + route);
          await expect(alternates).toHaveCount(3);
          const en = path || '/';
          for (const [language, target] of Object.entries({
            en,
            ru: '/ru' + path,
            'x-default': en,
          })) {
            await expect(
              page.locator(`link[rel="alternate"][hreflang="${language}"]`),
            ).toHaveAttribute('href', origin + target);
          }
        } else {
          await expect(canonical).toHaveCount(0);
          await expect(alternates).toHaveCount(0);
        }
        const title = await page.title();
        const meta = (attr: string) =>
          page.locator('meta[name="' + attr + '"],meta[property="' + attr + '"]');
        const description = await meta('description').getAttribute('content');
        expect(title).toBeTruthy();
        expect(description).toBeTruthy();
        expect(titles.has(title)).toBe(false);
        expect(descriptions.has(description!)).toBe(false);
        titles.add(title);
        descriptions.add(description!);
        for (const prefix of ['twitter', 'og']) {
          await expect(meta(prefix + ':title')).toHaveAttribute('content', title);
          await expect(meta(prefix + ':description')).toHaveAttribute('content', description!);
        }
        const item = published.find((p) => path === '/work/' + p.slug);
        if (item) await expect(page.locator('main article')).toHaveCount(1);
        await expect(meta('twitter:card')).toHaveAttribute(
          'content',
          origin ? 'summary_large_image' : 'summary',
        );
        for (const prefix of ['og', 'twitter']) {
          if (!origin) {
            await expect(meta(prefix + ':image')).toHaveCount(0);
            continue;
          }
          const src = item?.cover?.src ?? `/images/vb-bento-${locale}.png`;
          if (src.startsWith('media/')) {
            const imageUrl = new URL((await meta(prefix + ':image').getAttribute('content'))!);
            expect(imageUrl.origin).toBe(origin);
            expect(imageUrl.pathname).toMatch(/^\/_next\/static\/media\//);
            expect((await page.request.get(imageUrl.pathname)).ok()).toBe(true);
          } else await expect(meta(prefix + ':image')).toHaveAttribute('content', origin + src);
          await expect(meta(prefix + ':image:alt')).toHaveAttribute(
            'content',
            item?.[locale].coverAlt ??
              (locale === 'en' ? /Viktor Belevtsev.*VB/ : /Виктор Белёвцев.*VB/),
          );
        }
        if (origin) {
          await expect(meta('og:image:width')).toHaveAttribute(
            'content',
            String(item?.cover?.width ?? 1200),
          );
          await expect(meta('og:image:height')).toHaveAttribute(
            'content',
            String(item?.cover?.height ?? 630),
          );
        }
        if (origin) await expect(meta('og:url')).toHaveAttribute('content', origin + route);
        else await expect(meta('og:url')).toHaveCount(0);
        await expect(meta('robots')).toHaveAttribute('content', expectedRobots);
        const script = page.locator('script[type="application/ld+json"]');
        if (owner && (path === '' || path === '/about')) {
          const schema = JSON.parse((await script.textContent())!);
          expect(schema).toEqual({
            '@context': 'https://schema.org',
            name: owner.displayName,
            ...(origin && { url: origin + route }),
            ...(path
              ? {
                  '@type': 'Person',
                  jobTitle: owner.story?.role,
                  sameAs: owner.links.map((l) => l.url),
                }
              : { '@type': 'WebSite', inLanguage: locale }),
          });
        } else await expect(script).toHaveCount(0);

        for (const href of await page
          .locator('a')
          .evaluateAll((nodes) => nodes.map((a) => (a as HTMLAnchorElement).href))) {
          const link = new URL(href);
          if (link.origin === baseURL) {
            if (
              item?.screenshots &&
              (link.pathname.startsWith('/_next/static/media/') ||
                link.pathname.startsWith('/images/'))
            ) {
              const media = await page.request.get(link.pathname);
              expect(media.ok()).toBe(true);
              expect(media.headers()['content-type']).toMatch(/^image\//);
              continue;
            }
            expect(paths.flatMap((p) => [p || '/', '/ru' + p, '/en' + p])).toContain(link.pathname);
            if (link.hash && link.pathname === route)
              expect(
                await page.evaluate(
                  (id) => !!document.getElementById(id),
                  decodeURIComponent(link.hash.slice(1)),
                ),
              ).toBe(true);
          } else {
            expect(['https:', 'mailto:']).toContain(link.protocol);
            expect(link.username + link.password).toBe('');
          }
        }
      }
    }
  });

  test('privacy gate and license text without JavaScript', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 680 });
    for (const prefix of ['', '/ru']) {
      await page.goto(prefix || '/');
      await expect(page.locator('.preferences-button')).toBeHidden();
      await expect(page.locator('footer a[href="#top"]')).toHaveCount(0);
      const links = page.locator('.legal-links a');
      await expect(links).toHaveCount(noticesVisible ? 2 : 0);
      if (noticesVisible) {
        for (const [index, path] of ['/privacy', '/cookies'].entries()) {
          const link = links.nth(index);
          await expect(link).toHaveAttribute('href', prefix + path);
          await page.locator('footer .contact-actions a, footer a[href="#top"]').last().focus();
          for (let i = 0; i <= index; i++) await page.keyboard.press('Tab');
          await expect(link).toBeFocused();
          await link.press('Enter');
          await expect(page).toHaveURL(prefix + path);
        }
      }
      await page.goto('/third-party-notices.txt');
      await expect(page).toHaveURL('/third-party-notices.txt');
      await expect(page.locator('body')).toContainText('Third-party notices');
    }
  });

  test('crawl policy, translated sitemap and draft exclusion', async ({ page, request }) => {
    const robots = await request.get('/robots.txt');
    expect(robots.status()).toBe(200);
    expect((await robots.text()).trim()).toBe(
      'User-Agent: *\n' +
        (expectIndexing ? 'Allow: /' : 'Disallow: /') +
        (origin ? '\n\nSitemap: ' + origin + '/sitemap.xml' : ''),
    );
    const res = await request.get('/sitemap.xml');
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toContain('xml');
    const entries = await page.evaluate(
      (xml) => {
        const doc = new DOMParser().parseFromString(xml, 'application/xml');
        if (doc.documentElement.localName !== 'urlset') throw Error('Invalid sitemap');
        return Array.from(doc.getElementsByTagName('url'), (node) => ({
          url: node.querySelector('loc')?.textContent,
          languages: Object.fromEntries(
            Array.from(
              node.getElementsByTagNameNS('http://www.w3.org/1999/xhtml', 'link'),
              (el) => [el.getAttribute('hreflang'), el.getAttribute('href')],
            ),
          ),
        }));
      },
      await res.text(),
    );
    const expected = origin
      ? paths.flatMap((path) => {
          const en = origin + (path || '/'),
            ru = origin + '/ru' + path;
          return [en, ru].map((url) => ({ url, languages: { en, ru, 'x-default': en } }));
        })
      : [];
    expect(entries).toHaveLength(expected.length);
    expect(entries).toEqual(expect.arrayContaining(expected));
    for (const slug of [
      'missing',
      ...projects.filter((p) => p.status === 'draft').map((p) => p.slug),
    ]) {
      for (const prefix of ['', '/ru']) {
        const response = await page.goto(prefix + '/work/' + slug);
        expect(response?.status()).toBe(404);
        await expect(
          page.locator('link[rel=canonical],link[hreflang],script[type="application/ld+json"]'),
        ).toHaveCount(0);
        await expect(page.locator('meta[name=robots]').first()).toHaveAttribute(
          'content',
          /noindex/,
        );
      }
    }
  });
});

for (const lang of ['en', 'ru']) {
  test(lang + ' forced colors keep keyboard focus through the compact menu', async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(lang === 'en' ? '/' : '/ru');
    await expect(page.locator('.theme-picker')).toBeEnabled();
    await page.keyboard.press('Tab');
    await expect(page.locator(':focus')).toHaveAttribute('href', '#content');
    const button = page.locator('.site-toggle');
    await button.focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
    await expect(page.locator('nav a').first()).toBeFocused();
    await expect(page.locator('nav a').first()).toHaveCSS('outline-style', 'solid');
    await page.keyboard.press('Escape');
    await expect(button).toBeFocused();
    await expect(button).toHaveCSS('outline-style', 'solid');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  });
}
