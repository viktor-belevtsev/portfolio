import { SiteShell } from '@/components/layout/site-shell';
import { BentoGrid } from '@/components/sections/bento-grid';
import { profile, projects } from '@/content/generated/catalog';
import { routes } from '@/i18n/navigation';
import { pageMetadata } from '@/lib/metadata';
import { StructuredData } from '@/components/structured-data';

export const generateMetadata = () => pageMetadata('Home');

export default function Home() {
  return (
    <SiteShell section="Home" href={routes.Home}>
      <StructuredData section="Home" />
      <BentoGrid profile={profile} projects={projects} />
    </SiteShell>
  );
}
