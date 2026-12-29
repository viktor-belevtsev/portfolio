import type { MetadataRoute } from 'next';
import { noticesPublished } from '@/content/generated/notices.json';
import { projects } from '@/content/generated/catalog';
import { projectRoute, routes } from '@/i18n/navigation';
import { locales } from '@/i18n/locales';
import { languageUrls } from '@/lib/urls';

export default function sitemap(): MetadataRoute.Sitemap {
  const pages = [
    routes.Home,
    routes.About,
    routes.Contact,
    routes.Work,
    ...(noticesPublished ? [routes.Privacy, routes.Cookies] : []),
    ...projects.map((p) => projectRoute(p.slug)),
  ];
  return pages.flatMap((href) => {
    const languages = languageUrls(href);
    if (!languages) return [];
    return locales.map((locale) => ({ url: languages[locale], alternates: { languages } }));
  });
}
