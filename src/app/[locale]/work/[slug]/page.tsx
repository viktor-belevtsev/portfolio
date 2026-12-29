import { notFound } from 'next/navigation';
import { getLocale } from 'next-intl/server';
import { SiteShell } from '@/components/layout/site-shell';
import { CaseStudy } from '@/components/sections/case-study';
import { projectRoute } from '@/i18n/navigation';
import { projects, bodies } from '@/content/generated/catalog';
import staticParams from '@/content/generated/params.json';
import { localizedMetadata } from '@/lib/metadata';

type Props = PageProps<'/[locale]/work/[slug]'>;

export const dynamicParams = false;
export function generateStaticParams(): { slug: string }[] {
  return staticParams;
}

async function getDetail({ params }: Props) {
  const { slug } = await params;
  const index = projects.findIndex((item) => item.slug === slug);
  if (index < 0) notFound();
  const locale = await getLocale();
  return { index, locale, project: projects[index], copy: projects[index].translations[locale] };
}

export async function generateMetadata(props: Props) {
  const {
    project: { slug, cover },
    copy: { title, summary, coverAlt },
  } = await getDetail(props);
  return localizedMetadata(
    projectRoute(slug),
    title,
    summary,
    cover && { ...cover, alt: coverAlt },
  );
}

export default async function Project(props: Props) {
  const { index, locale, project, copy } = await getDetail(props);
  const { default: Body } = await bodies[copy.bodyPath]();
  return (
    <SiteShell section="Detail" href={projectRoute(project.slug)}>
      <CaseStudy
        project={project}
        locale={locale}
        previous={projects[index - 1]}
        next={projects[index + 1]}
      >
        <Body />
      </CaseStudy>
    </SiteShell>
  );
}
