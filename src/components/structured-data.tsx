import { getLocale } from 'next-intl/server';
import { profile } from '@/content/generated/catalog';
import { routes } from '@/i18n/navigation';
import { localProfile } from '@/lib/content/profile';
import { languageUrls } from '@/lib/urls';

export async function StructuredData({ section }: { section: 'Home' | 'About' }) {
  const locale = await getLocale();
  const owner = localProfile(profile, locale);
  if (!owner) return null;
  const url = languageUrls(routes[section])?.[locale];
  const data = {
    '@context': 'https://schema.org',
    name: owner.displayName,
    url,
    ...(section === 'Home'
      ? { '@type': 'WebSite', inLanguage: locale }
      : {
          '@type': 'Person',
          jobTitle: owner.story?.role,
          sameAs: owner.links.map((link) => link.url),
        }),
  };
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }}
    />
  );
}
