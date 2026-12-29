import { noticesPublished } from '@/content/generated/notices.json';
import { getPathname, type Route } from '@/i18n/navigation';
import { canonicalOrigin } from './env/server';

export const indexingAllowed = Boolean(canonicalOrigin && noticesPublished);

export function languageUrls(href: Route) {
  if (!canonicalOrigin) return;
  const en = new URL(getPathname({ locale: 'en', href }), canonicalOrigin).href;
  const ru = new URL(getPathname({ locale: 'ru', href }), canonicalOrigin).href;
  return { en, ru, 'x-default': en };
}
