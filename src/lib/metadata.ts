import type { Metadata } from 'next';
import { getLocale, getTranslations } from 'next-intl/server';
import { routes, type Section, type Route } from '../i18n/navigation';
import { profile, projects } from '@/content/generated/catalog';
import { localProfile } from './content/profile';
import { canonicalOrigin } from './env/server';
import { indexingAllowed, languageUrls } from './urls';

const ogLocale = { en: 'en_US', ru: 'ru_RU' } as const;

export async function pageMetadata(section: Section): Promise<Metadata> {
  const t = await getTranslations(section);
  const owner = localProfile(profile, await getLocale());
  if (section === 'Home' && owner?.story) {
    return localizedMetadata(
      routes.Home,
      owner.displayName + ' — ' + owner.story.role,
      owner.story.intro,
    );
  }
  const description =
    section === 'About' && owner?.story
      ? owner.story.bio[0]
      : section === 'Work' && !projects.length
        ? (await getTranslations('Work'))('emptyDescription')
        : t('description');
  return localizedMetadata(routes[section], t('title'), description);
}

export async function localizedMetadata(
  href: Route | undefined,
  label: string,
  description: string,
  cover?: { src: string; width: number; height: number; alt?: string },
): Promise<Metadata> {
  if (!href) return { title: label, description };
  const locale = await getLocale();
  const siteName = localProfile(profile, locale)?.displayName;
  const title = href === routes.Home || !siteName ? label : label + ' — ' + siteName;
  const languages = languageUrls(href);
  const url = languages?.[locale];
  const { src, width, height, alt } = cover ?? {
    src: `/images/vb-bento-${locale}.png`,
    width: 1200,
    height: 630,
    alt: (await getTranslations('Social'))('imageAlt'),
  };
  const images = canonicalOrigin
    ? [{ url: new URL(src, canonicalOrigin).href, width, height, alt }]
    : undefined;
  return {
    title,
    description,
    robots: { index: indexingAllowed, follow: indexingAllowed },
    alternates: languages && { canonical: url, languages },
    openGraph: {
      title,
      description,
      siteName,
      url,
      images,
      type: 'website',
      locale: ogLocale[locale],
      alternateLocale: ogLocale[locale === 'en' ? 'ru' : 'en'],
    },
    twitter: { card: images ? 'summary_large_image' : 'summary', title, description, images },
  };
}
