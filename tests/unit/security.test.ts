import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { NextAdapter } from 'next';
import { describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import { documentPolicy, generateAdapterPolicies } from '../../src/lib/security/build-csp';
import { POST } from '../../src/app/api/preferences/route';
import { productionOrigin } from '../../src/lib/env/public';

describe('static CSP generation', () => {
  const script = '<script>self.__next_f.push([0])</script>';
  it('only authorizes the bytes of this page and deduplicates identical scripts', () => {
    const policy = documentPolicy(script);
    expect(documentPolicy(script + script)).toBe(policy);
    expect(documentPolicy(script.replace('[0]', '[1]'))).not.toBe(policy);
    expect(policy).toContain("style-src-attr 'none'");
    expect(policy).not.toMatch(/unsafe-inline|unsafe-eval|nonce-/);
  });
  it('rejects missing bootstrap and unreviewed scripts or style attributes', () => {
    expect(() => documentPolicy('')).toThrow(/bootstrap/);
    expect(() => documentPolicy(script + '<script>window.test=1</script>')).toThrow(/script/);
    expect(() => documentPolicy(script + '<p style="display:none">')).toThrow(/style/);
  });
});
it('expires only the host-scoped preference securely on a simulated HTTPS request', () => {
  const response = POST(
    new NextRequest(productionOrigin + '/api/preferences', {
      method: 'POST',
      headers: {
        host: 'belevtsev.com',
        origin: productionOrigin,
        'sec-fetch-site': 'same-origin',
        'x-reset-preferences': '1',
      },
    }),
  );
  expect(response.status).toBe(204);
  expect(response.headers.get('cache-control')).toBe('private, no-store');
  const cookie = response.headers.get('set-cookie')!;
  for (const flag of [
    'portfolio-locale=',
    'HttpOnly',
    'Secure',
    'SameSite=Lax',
    'Max-Age=0',
    'Path=/',
  ])
    expect(cookie.split('; ').map((part) => part.toLowerCase())).toContain(flag.toLowerCase());
  expect(cookie).not.toMatch(/domain=/i);
});

describe('adapter CSP generation', () => {
  type Context = Parameters<NonNullable<NextAdapter['onBuildComplete']>>[0];
  function fixture(run: (context: Context, target: string) => void) {
    const root = mkdtempSync(join(tmpdir(), 'portfolio-csp-'));
    try {
      const generated = join(root, 'src/content/generated');
      mkdirSync(generated, { recursive: true });
      const target = join(generated, 'csp.json');
      writeFileSync(target, '{}');
      writeFileSync(join(generated, 'params.json'), '[]');
      writeFileSync(join(generated, 'notices.json'), '{"noticesVisible":false}');
      const notices = join(root, 'THIRD_PARTY_NOTICES.md');
      writeFileSync(notices, 'Reviewed notices\n');
      const body = join(root, 'opaque.body');
      writeFileSync(body, readFileSync(notices));
      const prerenders = [
        { pathname: '/third-party-notices.txt', fallback: { filePath: body } },
        ...['en', 'ru'].flatMap((locale) =>
          ['', '/404', '/work', '/about', '/contact', '/privacy', '/cookies'].map(
            (suffix, index) => {
              const filePath = join(root, locale + '-' + index + '.html');
              writeFileSync(filePath, '<script>self.__next_f.push([0])</script>');
              return {
                pathname: '/' + locale + suffix,
                fallback: { filePath, initialStatus: index >= 5 ? 404 : 200 },
              };
            },
          ),
        ),
      ];
      // Only the adapter fields consumed by the generator are needed here.
      const context = {
        projectDir: root,
        config: { outputHashSalt: 'test' },
        outputs: {
          prerenders,
          staticFiles: [],
          middleware: {
            assets: { 'src/content/generated/csp.json': target },
            assetsHashes: { 'src/content/generated/csp.json': 'stale' },
          },
          pages: [],
          pagesApi: [],
          appPages: [],
          appRoutes: [],
        },
      } as unknown as Context;
      run(context, target);
    } finally {
      rmSync(root, { force: true, recursive: true });
    }
  }

  it('hashes opaque prerender files and updates the traced manifest fingerprint', () => {
    fixture((context, target) => {
      generateAdapterPolicies(context);
      const manifest = JSON.parse(readFileSync(target, 'utf8'));
      expect(Object.keys(manifest)).toHaveLength(10);
      expect(manifest['/ru/about']).toContain("script-src 'self' 'sha256-");
      expect(manifest['/ru/privacy']).toBeUndefined();
      expect(context.outputs.middleware?.assetsHashes['src/content/generated/csp.json']).toMatch(
        /^[0-9a-f]{64}$/,
      );
    });
  });
  it('fails closed if a required document is missing', () => {
    fixture((context) => {
      context.outputs.prerenders = context.outputs.prerenders.filter(
        (output) => output.pathname !== '/ru/about',
      );
      expect(() => generateAdapterPolicies(context)).toThrow('Missing static HTML for /ru/about');
    });
  });
  it('fails closed if a hidden notice is not a 404', () => {
    fixture((context) => {
      const notice = context.outputs.prerenders.find((output) => output.pathname === '/ru/privacy');
      notice!.fallback!.initialStatus = 200;
      expect(() => generateAdapterPolicies(context)).toThrow('Unexpected public notice');
    });
  });
  it('fails closed if the trace target is absent', () => {
    fixture((context) => {
      context.outputs.middleware!.assets = {};
      expect(() => generateAdapterPolicies(context)).toThrow('Missing CSP asset');
    });
  });
});
