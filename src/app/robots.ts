import type { MetadataRoute } from 'next';
import { indexingAllowed } from '@/lib/urls';
import { canonicalOrigin } from '@/lib/env/server';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: indexingAllowed ? { userAgent: '*', allow: '/' } : { userAgent: '*', disallow: '/' },
    sitemap: canonicalOrigin && new URL('/sitemap.xml', canonicalOrigin).href,
  };
}
