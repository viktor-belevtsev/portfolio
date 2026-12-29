import { resolve } from 'node:path';
import createMDX from '@next/mdx';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin();
export default createMDX({ options: { remarkPlugins: ['remark-gfm'] } })(
  withNextIntl({
    // Keep the provider adapter; hash its actual prerenders before packaging.
    ...(process.env.NEXT_ADAPTER_PATH
      ? { adapterPath: resolve('src/lib/security/vercel-adapter.ts') }
      : {}),
    poweredByHeader: false,
    images: {
      localPatterns: [
        { pathname: '/images/**', search: '' },
        { pathname: '/_next/static/media/**', search: '' },
      ],
      maximumRedirects: 0,
    },
    // Normalize the host and trailing slash together, with the response safeguards.
    skipTrailingSlashRedirect: true,
    serverExternalPackages: ['shiki'],
    // Keep numeric loopback hosts intact so locale rewrites stay on the original origin.
    skipProxyUrlNormalize: true,
    async headers() {
      return [
        {
          source: '/:path*',
          headers: [
            { key: 'X-Content-Type-Options', value: 'nosniff' },
            { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
            {
              key: 'Permissions-Policy',
              value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
            },
            { key: 'X-Frame-Options', value: 'DENY' },
          ],
        },
        {
          source:
            '/:path(api|api/.*|images|images/.*|_next|_next/.*|_vercel|_vercel/.*|favicon\\.ico|robots\\.txt|third-party-notices\\.txt|sitemap\\.xml)',
          headers: [
            {
              key: 'Content-Security-Policy',
              value: "default-src 'none'; base-uri 'none'; frame-ancestors 'none'",
            },
          ],
        },
        {
          source: '/images/:portrait(viktor-2026-[a-z0-9-]+).:format(webp|avif)',
          headers: [{ key: 'Cache-Control', value: 'public, max-age=86400' }],
        },
      ];
    },
  }),
);
