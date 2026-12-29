import { SiteShell } from '@/components/layout/site-shell';
import { WorkIndex } from '@/components/sections/work-index';
import { projects } from '@/content/generated/catalog';
import { routes } from '@/i18n/navigation';
import { pageMetadata } from '@/lib/metadata';
export const generateMetadata = () => pageMetadata('Work');
export default function Work() {
  return (
    <SiteShell section="Work" href={routes.Work}>
      <WorkIndex projects={projects} />
    </SiteShell>
  );
}
