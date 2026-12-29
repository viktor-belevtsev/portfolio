import { z } from 'zod';

export const productionOrigin = 'https://belevtsev.com';
export const approvedOrigins: readonly string[] = [productionOrigin];

const origin = z
  .url({ protocol: /^https?$/ })
  .transform((value) => new URL(value))
  .refine((url) => {
    return url.href === url.origin + '/';
  });

export function parsePublicEnv(siteUrl: string | undefined, production: boolean) {
  const parsed = origin.safeParse(siteUrl ?? (production ? undefined : 'http://localhost:3000'));
  if (!parsed.success) throw new Error('NEXT_PUBLIC_SITE_URL must be an HTTP(S) origin.');

  const url = parsed.data;
  const loopback = /^(localhost\.?|127\..*|\[::1\]|0\.0\.0\.0)$/i.test(url.hostname);
  if (production && (url.protocol !== 'https:' || loopback)) {
    throw new Error('NEXT_PUBLIC_SITE_URL must use a public HTTPS origin in production.');
  }
  return { siteUrl: url.origin };
}
