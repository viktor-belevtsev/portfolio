import type { ReactNode } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight } from 'lucide-react';
import { Gallery } from '@/components/ui/gallery';
import { MediaImage } from '@/components/ui/media-image';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/components/ui/link';
import { Heading } from '@/components/ui/primitives';
import { routes, projectRoute } from '@/i18n/navigation';
import type { Locale } from '@/i18n/routing';
import type { Project } from '@/lib/content/schema';

type Props = {
  project: Project;
  previous?: Project;
  next?: Project;
  locale: Locale;
  children: ReactNode;
};

export async function CaseStudy({ project, locale, previous, next, children }: Props) {
  const reader = await getTranslations('Reader');
  const t = await getTranslations('Work');
  const { period, stack, cover, screenshots, links } = project;
  const copy = project.translations[locale];
  const role = copy.role ?? project.role;
  return (
    <div className="case">
      <Link href={routes.Work} variant="nav" className="case-back">
        <ArrowLeft aria-hidden="true" size={18} />
        {t('back')}
      </Link>
      <article>
        <div className="case-intro">
          <div>
            <Heading level={1}>{copy.title}</Heading>
            <p>{copy.summary}</p>
          </div>
          {(copy.category || role || period || stack.length > 0 || links.length > 0) && (
            <div className="case-facts">
              {(copy.category || role || period || stack.length > 0) && (
                <dl>
                  {copy.category && (
                    <div>
                      <dt>{t('category')}</dt>
                      <dd>{copy.category}</dd>
                    </div>
                  )}
                  {role && (
                    <div>
                      <dt>{t('role')}</dt>
                      <dd>{role}</dd>
                    </div>
                  )}
                  {period && (
                    <div>
                      <dt>{t('period')}</dt>
                      <dd>{period}</dd>
                    </div>
                  )}
                  {stack.length > 0 && (
                    <div>
                      <dt>{t('stack')}</dt>
                      <dd>{stack.join(' · ')}</dd>
                    </div>
                  )}
                </dl>
              )}
              {links.length > 0 && (
                <div className="case-links">
                  {links.map(({ url, kind }, i) => (
                    <a key={i} href={url} rel="noreferrer" className="ui-link">
                      {kind === 'demo' ? new URL(url).hostname : t(kind)}
                      <ArrowUpRight aria-hidden="true" size={17} />
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
        {cover && (
          <MediaImage
            className="case-cover"
            {...cover}
            alt={copy.coverAlt!}
            sizes="(max-width:1200px) 100vw,1120px"
            loading="eager"
          />
        )}
        <div className="case-prose">{children}</div>
        {screenshots && (
          <section className="case-gallery">
            <Heading level={2}>{t('screens')}</Heading>
            <Gallery
              slides={screenshots.map((image, index) => ({
                ...image,
                alt: copy.screenshotAlts![index],
                caption: copy.captions?.[index],
              }))}
              labels={{
                open: reader('open'),
                close: reader('close'),
                zoom: reader('zoom'),
                prev: reader('prev'),
                next: reader('next'),
                loading: reader('loading'),
                failed: reader('failed'),
                retry: reader('retry'),
              }}
            />
          </section>
        )}
      </article>
      {(previous || next) && (
        <nav className="case-neighbors" aria-label={t('browse')}>
          {previous && (
            <Link className="work-surface" variant="nav" href={projectRoute(previous.slug)}>
              <span>
                <ArrowLeft size={18} aria-hidden="true" />
                {t('previous')}
              </span>
              {previous.translations[locale].title}
            </Link>
          )}
          {next && (
            <Link className="work-surface" variant="nav" href={projectRoute(next.slug)}>
              <span>
                {t('next')}
                <ArrowRight size={18} aria-hidden="true" />
              </span>
              {next.translations[locale].title}
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}
