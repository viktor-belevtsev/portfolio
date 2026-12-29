import { defineRouting } from 'next-intl/routing';
import { locales } from './locales';

export const routing = defineRouting({
  locales,
  defaultLocale: 'en',
  localePrefix: 'as-needed',
  localeDetection: false,
  localeCookie: false,
  // Page metadata uses the validated site origin instead of request headers.
  alternateLinks: false,
  pathnames: {
    '/': '/',
    '/work': '/work',
    '/work/[slug]': '/work/[slug]',
    '/privacy': '/privacy',
    '/cookies': '/cookies',
    '/about': '/about',
    '/contact': '/contact',
  },
});

export type Locale = (typeof routing.locales)[number];
