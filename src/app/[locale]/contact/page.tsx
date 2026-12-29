import { getLocale, getTranslations } from 'next-intl/server';
import { SiteShell } from '@/components/layout/site-shell';
import { Contact } from '@/components/sections/contact';
import { BrandMark } from '@/components/ui/brand';
import { profile } from '@/content/generated/catalog';
import { routes } from '@/i18n/navigation';
import { localProfile } from '@/lib/content/profile';
import { pageMetadata } from '@/lib/metadata';

export const generateMetadata = () => pageMetadata('Contact');

export default async function ContactPage() {
  const t = await getTranslations('Contact');
  const owner = localProfile(profile, await getLocale());
  return (
    <SiteShell section="Contact" href={routes.Contact}>
      <section className="contact-page">
        <div className="contact-heading">
          <BrandMark size={64} />
          <h1>{t('heading')}</h1>
          <p>{t('lead')}</p>
        </div>
        <Contact owner={owner} compact />
      </section>
    </SiteShell>
  );
}
