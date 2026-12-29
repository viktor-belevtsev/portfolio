import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { published, noticesVisible } from './catalog';

test.skip(process.env.TEST_DEV === '1', 'Hashes cover prerendered production documents');

function checkHeaders(headers: Record<string, string>) {
  expect(headers['strict-transport-security']).toBeUndefined(); // Local HTTP only.
  expect(headers['x-powered-by']).toBeUndefined();
  expect(headers['x-content-type-options']).toBe('nosniff');
  expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
  expect(headers['permissions-policy']).toBe(
    'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  );
  expect(headers['x-frame-options']).toBe('DENY');
}

for (const prefix of ['', '/ru']) {
  test(
    'static policy permits hydration and only first-party resources ' + (prefix || 'en'),
    async ({ page, baseURL }) => {
      const violations: string[] = [];
      const resources = new Set<string>();
      await page.exposeFunction('captureViolation', (value: string) => violations.push(value));
      await page.addInitScript(() => {
        document.addEventListener('securitypolicyviolation', (e) => {
          Reflect.get(window, 'captureViolation')(e.effectiveDirective + ' ' + e.blockedURI);
        });
      });
      page.on('pageerror', (e) => violations.push(e.message));
      page.on('request', (req) => {
        if (new URL(req.url()).origin !== baseURL) violations.push('unexpected origin');
        resources.add(req.resourceType());
      });
      const paths = [
        '',
        '/work',
        '/about',
        '/contact',
        ...(noticesVisible ? ['/privacy', '/cookies'] : []),
        ...published.map((p) => '/work/' + p.slug),
        '/absent-route',
      ];
      for (const path of paths) {
        const response = await page.goto(prefix + path || '/');
        expect(response?.status()).toBe(path === '/absent-route' ? 404 : 200);
        const headers = response!.headers();
        checkHeaders(headers);
        const csp = headers['content-security-policy'];
        expect(csp).toContain("default-src 'none'");
        expect(csp).toContain("frame-ancestors 'none'");
        expect(csp).toContain("script-src-attr 'none'");
        expect(csp).toContain("script-src 'self' 'sha256-");
        expect(csp).not.toMatch(/unsafe-inline|unsafe-eval|nonce-|\*/);
        // Independently parse the actual HTTP body with the browser and use Web Crypto.
        // No imports from the policy generator or its build manifest.
        const hashes = await page.evaluate(
          async (source) => {
            const doc = new DOMParser().parseFromString(source, 'text/html');
            const digest = async (texts: string[]) =>
              Promise.all(
                [...new Set(texts)].map(async (text) => {
                  const hash = await crypto.subtle.digest(
                    'SHA-256',
                    new TextEncoder().encode(text),
                  );
                  return "'sha256-" + btoa(String.fromCharCode(...new Uint8Array(hash))) + "'";
                }),
              );
            return {
              scripts: await digest(
                Array.from(doc.scripts)
                  .filter((s) => !s.src && s.type !== 'application/ld+json' && s.text)
                  .map((s) => s.text),
              ),
              attrs: await digest(
                Array.from(doc.querySelectorAll('[style]'), (el) => el.getAttribute('style')!),
              ),
            };
          },
          await response!.text(),
        );
        const listed = (directive: string) =>
          csp
            .split(';')
            .find((d) => d.trim().startsWith(directive + ' '))
            ?.match(/'sha256-[^']+'/g) ?? [];
        expect(listed('script-src').sort()).toEqual(hashes.scripts.sort());
        expect(listed('style-src-attr').sort()).toEqual(hashes.attrs.sort());
        await page.evaluate(() => document.fonts.ready);
        await expect(page.locator('.theme-picker:enabled')).toHaveCount(1);
        const choice = path === '' ? 'dark' : 'light';
        await page.locator('input[value=' + choice + ']').check();
        await expect(page.locator('html')).toHaveAttribute('data-theme', choice);
        await expect(page.locator('html')).toHaveAttribute('lang', prefix ? 'ru' : 'en');
        if (path === '') {
          const next = page.locator('.reel-buttons button').last();
          if (await next.count()) {
            await next.click();
            await expect(page.locator('.reel-slide')).toHaveCount(1);
          }
          await page.locator('.bio').click();
          await expect(page).toHaveURL(prefix + '/about');
          await page.evaluate(() => document.activeViewTransition?.finished);
        } else if (await page.locator('.gallery-grid figure a').count()) {
          await page.locator('.gallery-grid figure a').first().press('Enter');
          await expect(page.locator('.viewer img')).toBeVisible();
          await page.keyboard.press('Escape');
        }
        expect(violations, path).toEqual([]);
      }
      for (const type of ['script', 'font', 'stylesheet', 'image'])
        expect(resources.has(type)).toBe(true);
      expect(violations).toEqual([]);
    },
  );
}

test('the browser blocks an unlisted inline script', async ({ page }) => {
  await page.goto('/');
  const result = await page.evaluate(
    () =>
      new Promise<string>((resolve) => {
        document.addEventListener(
          'securitypolicyviolation',
          (e) => resolve(e.disposition + ' ' + e.effectiveDirective),
          { once: true },
        );
        const probe = document.createElement('script');
        probe.textContent = "document.documentElement.dataset.probe = 'ran'";
        document.head.append(probe);
        if (document.documentElement.dataset.probe) resolve('ran');
      }),
  );
  expect(result).toBe('enforce script-src-elem');
});

test('static assets, discovery resources and preference responses carry safeguards', async ({
  request,
}) => {
  for (const path of [
    '/robots.txt',
    '/sitemap.xml',
    '/favicon.ico',
    '/images/vb.svg',
    '/images/vb-bento-en.png',
  ]) {
    const res = await request.get(path);
    expect(res.status()).toBe(200);
    checkHeaders(res.headers());
    expect(res.headers()['content-security-policy']).toContain("default-src 'none'");
  }
  // No network access or off-site content is needed by the optimizer.
  for (const source of ['/about', '/images/vb-bento-en.png?source=other']) {
    const image = await request.get('/_next/image', { params: { url: source, w: 640, q: 75 } });
    expect(image.status()).toBe(400);
  }
  const rejected = await request.post('/api/preferences');
  expect(rejected.status()).toBe(403);
  checkHeaders(rejected.headers());
  expect(rejected.headers()['content-security-policy']).toContain("frame-ancestors 'none'");
});

test('license text is byte-exact and independent of locale negotiation', async ({ request }) => {
  const source = readFileSync('THIRD_PARTY_NOTICES.md');
  new TextDecoder('utf-8', { fatal: true }).decode(source);
  const path = '/third-party-notices.txt';
  for (const language of ['en', 'ru']) {
    const headers = { 'Accept-Language': language, Cookie: 'portfolio-locale=' + language };
    for (const method of ['GET', 'HEAD']) {
      const res = await request.fetch(path, { method, headers, maxRedirects: 0 });
      expect(res.status()).toBe(200);
      const h = res.headers();
      checkHeaders(h);
      expect(h.location).toBeUndefined();
      expect(h['set-cookie']).toBeUndefined();
      expect(h['content-type']).toBe('text/plain; charset=utf-8');
      expect(h['content-security-policy']).toBe(
        "default-src 'none'; base-uri 'none'; frame-ancestors 'none'",
      );
      expect(h['x-robots-tag']).toBe('noindex, nofollow');
      expect(h['cache-control']).toContain('must-revalidate');
      if (method === 'GET') expect((await res.body()).equals(source)).toBe(true);
    }
  }
});

test('only the public text route serves the license file', async ({ request }) => {
  for (const path of [
    '/en/third-party-notices.txt',
    '/ru/third-party-notices.txt',
    '/THIRD_PARTY_NOTICES.md',
    '/compliance/sbom.cdx.json',
    '/scripts/shiki-audit.mjs',
    '/scripts/sbom.mjs',
    '/docs/AUTHORING.md',
    '/docs/AUTHORING.ru.md',
    '/docs/ARCHITECTURE.md',
    '/docs/assets/banner-dark.png',
    '/docs/private.md',
    '/docs/reports/audit.md',
    '/docs/legal/register.md',
    '/src/content/notice-release.json',
    '/tests/check-repository.ts',
    '/README.md',
    '/README.ru.md',
    '/.env.example',
  ]) {
    const res = await request.get(path, { maxRedirects: 0 });
    expect(res.status(), path).toBe(404);
    expect(res.headers()['content-type']).toContain('text/html');
  }
});

test('www uses one fixed HTTPS destination and preserves locale and query', async ({ request }) => {
  for (const path of [
    '/',
    '/ru/about?ref=portfolio',
    '/work',
    '/ru/about/',
    '/images/vb.svg',
    '/robots.txt',
    '/third-party-notices.txt',
    '/missing?ref=x&ref=y',
  ]) {
    const res = await request.get(path, {
      headers: { Host: 'www.belevtsev.com' },
      maxRedirects: 0,
    });
    expect(res.status()).toBe(308);
    checkHeaders(res.headers());
    expect(res.headers()['content-security-policy']).toContain("default-src 'none'");
    expect(new URL(res.headers().location).href).toBe(
      'https://belevtsev.com' + (path === '/ru/about/' ? '/ru/about' : path),
    );
  }
  for (const path of ['/', '/ru/work/portfolio-2026?ref=site', '/robots.txt']) {
    const alias = await request.get(path, {
      headers: { Host: 'portfolio-alias.example.org' },
      maxRedirects: 0,
    });
    expect(alias.status()).toBe(308);
    checkHeaders(alias.headers());
    expect(alias.headers().location).toBe('https://belevtsev.com' + path);
  }
  const apex = await request.get('/ru/about', {
    headers: { Host: 'belevtsev.com' },
    maxRedirects: 0,
  });
  expect(apex.status()).toBe(200);
});

test('safeguards remain on redirects, errors and optimized media', async ({ request }) => {
  for (const [path, status] of [
    ['/about/', 308],
    ['/en/about', 307],
    ['/api/preferences', 405],
    ['/api/unknown', 404],
    ['/images/absent.png', 404],
    ['/_next/static/absent.js', 404],
    ['/_vercel/missing', 404],
    ['/_next/image', 400],
    ['/_next/image?url=%2Fimages%2Fvb-bento-en.png&w=640&q=75', 200],
  ] as const) {
    const res = await request.get(path, { maxRedirects: 0 });
    expect(res.status(), path).toBe(status);
    checkHeaders(res.headers());
    const csp = res.headers()['content-security-policy'];
    if (status === 200) {
      expect(res.headers()['content-type']).toMatch(/^image\//);
      expect(csp).toContain('sandbox');
    } else expect(csp).toContain("default-src 'none'");
  }
});
