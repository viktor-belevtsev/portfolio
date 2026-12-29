import { afterEach, describe, expect, it, vi } from 'vitest';
import { parsePublicEnv } from '../../src/lib/env/public';

vi.mock('server-only', () => ({}));

describe('public environment', () => {
  it('works locally without any secrets', () => {
    expect(parsePublicEnv(undefined, false)).toEqual({ siteUrl: 'http://localhost:3000' });
  });

  it('normalizes a production origin', () => {
    expect(parsePublicEnv('https://portfolio.example/', true).siteUrl).toBe(
      'https://portfolio.example',
    );
  });

  it.each([
    undefined,
    '',
    'http://portfolio.example',
    'https://localhost',
    'https://127.0.0.1',
    'https://[::1]',
    'javascript:void(0)',
    'https://portfolio.example/work',
    'https://portfolio.example?query',
    'https://user@portfolio.example',
  ])('rejects unsafe production input %s', (siteUrl) => {
    expect(() => parsePublicEnv(siteUrl, true)).toThrow('NEXT_PUBLIC_SITE_URL');
  });
});

describe('server deployment gates', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('fails closed when the production signal has no origin', async () => {
    vi.stubEnv('VERCEL_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', undefined);
    await expect(import('../../src/lib/env/server')).rejects.toThrow('NEXT_PUBLIC_SITE_URL');
  });

  it.each(['production', 'preview', 'development'])(
    'gates the official origin for %s',
    async (mode) => {
      vi.stubEnv('VERCEL_ENV', mode);
      vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://belevtsev.com/');
      const { canonicalOrigin } = await import('../../src/lib/env/server');
      expect(canonicalOrigin).toBe(mode === 'production' ? 'https://belevtsev.com' : undefined);
    },
  );

  it('does not trust an arbitrary HTTPS origin in production', async () => {
    vi.stubEnv('VERCEL_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://unapproved.example');
    const { publicEnv, canonicalOrigin } = await import('../../src/lib/env/server');
    expect(publicEnv.siteUrl).toBe('https://unapproved.example');
    expect(canonicalOrigin).toBeUndefined();
  });
});
