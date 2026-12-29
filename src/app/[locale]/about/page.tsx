import { getLocale } from 'next-intl/server';
import { SiteShell } from '@/components/layout/site-shell';
import { AboutProfile } from '@/components/sections/about';
import { profile } from '@/content/generated/catalog';
import { routes } from '@/i18n/navigation';
import { localProfile } from '@/lib/content/profile';
import { pageMetadata } from '@/lib/metadata';
import { StructuredData } from '@/components/structured-data';

export const generateMetadata = () => pageMetadata('About');

export default async function About() {
  return (
    <SiteShell section="About" href={routes.About}>
      <StructuredData section="About" />
      <AboutProfile owner={localProfile(profile, await getLocale())} />
    </SiteShell>
  );
}
