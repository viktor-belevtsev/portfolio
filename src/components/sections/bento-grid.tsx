import { MediaImage } from '@/components/ui/media-image';
import { ArrowRight, ArrowUpRight, Fingerprint } from 'lucide-react';
import { getLocale, getTranslations } from 'next-intl/server';
import { BrandMark } from '@/components/ui/brand';
import { Link } from '@/components/ui/link';
import { getPathname, projectRoute, routes } from '@/i18n/navigation';
import { localProfile, portraitProps } from '@/lib/content/profile';
import { homeProjects } from '@/lib/content/home';
import type { Profile, Project } from '@/lib/content/schema';
import type { Locale } from '@/i18n/routing';
import { ProjectShowcase } from './project-showcase';
import { ProjectIndexArt, SiteStack } from './mosaic-art';

function Arrow() {
  return (
    <span className="tile-arrow">
      <ArrowUpRight size={21} aria-hidden="true" />
    </span>
  );
}

// The same in-flow content sizes a static card and a rotating one. The sizing
// copy has no image request, link or accessible duplicate.
function ProjectBody({
  project,
  locale,
  measure = false,
}: {
  project: Project;
  locale: Locale;
  measure?: boolean;
}) {
  const { title, summary, coverAlt } = project.translations[locale];
  return (
    <>
      {project.cover && (
        <div className="project-image">
          {!measure && (
            <MediaImage {...project.cover} alt={coverAlt!} sizes="(min-width: 64rem) 300px, 50vw" />
          )}
        </div>
      )}
      <h2>
        {title} <ArrowUpRight size={20} aria-hidden="true" />
      </h2>
      {!project.cover && <ProjectIndexArt />}
      <p>{summary}</p>
    </>
  );
}

export async function BentoGrid({
  profile,
  projects,
}: {
  profile: Profile;
  projects: readonly Project[];
}) {
  const locale = await getLocale();
  const t = await getTranslations('Mosaic');
  const nav = await getTranslations('Navigation');
  const featured = homeProjects(projects);
  const [lead] = featured;
  // Exercise the real carousel with public destinations, never draft project data.
  const demo =
    process.env.VERCEL_ENV === 'preview' && process.env.VERCEL === '1' && !projects.length;
  const samples = demo
    ? (
        [
          [routes.Work, nav('work'), nav('viewWork'), 'work'],
          [routes.About, nav('about'), t('stack'), 'about'],
          [routes.Contact, nav('contact'), 'Telegram · Email', 'contact'],
        ] as const
      ).map(([href, label, summary, art]) => ({
        href: getPathname({ locale, href }),
        title: t('demo') + ' · ' + label,
        summary,
        art,
      }))
    : null;
  const owner = localProfile(profile, locale);
  const story = owner?.story;
  const skills = profile?.skills ?? [];
  return (
    <>
      <div className="identity">
        <div className="identity-body tile">
          <div className="identity-mark">
            <span>{story?.role ?? owner?.displayName ?? t('edition')}</span>
          </div>
          <h1>{story?.greeting ?? t('title')}</h1>
        </div>
        <div className="identity-intro tile">
          {story && <p>{story.intro}</p>}
          <Link href={routes.Work} variant="nav">
            {nav('viewWork')}
            <ArrowRight aria-hidden="true" size={18} />
          </Link>
        </div>
      </div>
      <div className="tile portrait">
        {owner?.portrait ? (
          <MediaImage
            branded
            {...portraitProps(owner.portrait)}
            alt={t('portrait', { name: owner.displayName })}
            // Cover scales the 3:4 crop to the full tile height, including the 21rem desktop row.
            sizes="(min-width:62rem) 252px, (min-width:43rem) max(222px, 25vw), (min-width:19.75rem) clamp(108px, 37.5vw - 13.5px, 204px), 100vw"
            loading="eager"
          />
        ) : (
          <BrandMark size={96} />
        )}
      </div>
      {samples || featured.length > 1 ? (
        <ProjectShowcase
          items={
            samples ??
            featured.map(({ slug, cover, translations }) => {
              const { title, summary, coverAlt } = translations[locale];
              return {
                href: getPathname({ locale, href: projectRoute(slug) }),
                title,
                summary,
                cover,
                coverAlt,
              };
            })
          }
          labels={{
            title: t('featured'),
            carousel: t('carousel'),
            previous: t('previous'),
            next: t('next'),
            pause: t('pause'),
            resume: t('resume'),
          }}
        >
          {samples ? (
            <>
              <h2>{samples[0].title}</h2>
              <ProjectIndexArt />
              <p>{samples[0].summary}</p>
            </>
          ) : (
            <ProjectBody project={lead} locale={locale} measure />
          )}
        </ProjectShowcase>
      ) : lead ? (
        <Link variant="nav" className="tile showcase first" href={projectRoute(lead.slug)}>
          <ProjectBody project={lead} locale={locale} />
        </Link>
      ) : (
        <Link href={routes.Work} variant="nav" className="tile first empty-work">
          <h2>
            {t('work')}
            <ArrowUpRight aria-hidden="true" size={20} />
          </h2>
          <ProjectIndexArt />
          <p>
            {projects.some((project) => project.status === 'published')
              ? nav('viewWork')
              : t('empty')}
          </p>
        </Link>
      )}
      <section className="tile stack">
        <h2>{skills.length ? t('skills') : t('stack')}</h2>
        {skills.length ? (
          <ul className="skill-groups">
            {skills.map(({ id, technologies }) => (
              <li key={id}>
                {technologies.map((name, index) => (
                  <span key={index}>{name}</span>
                ))}
              </li>
            ))}
          </ul>
        ) : (
          <SiteStack tools={owner?.siteStack} />
        )}
      </section>
      <Link href={routes.About} className="tile bio" variant="nav">
        <h2>{t('about')}</h2>
        {story ? (
          <div className="bio-next">
            <h3>{story.nextTitle}</h3>
            <p>{story.next}</p>
          </div>
        ) : (
          <Fingerprint aria-hidden="true" strokeWidth={0.65} />
        )}
        <Arrow />
      </Link>
    </>
  );
}
