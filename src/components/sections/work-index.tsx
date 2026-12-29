import { ArrowLeft, ArrowUpRight } from 'lucide-react';
import { BrandMark, monogram } from '@/components/ui/brand';
import { MediaImage } from '@/components/ui/media-image';
import { getTranslations, getLocale } from 'next-intl/server';
import { Link } from '@/components/ui/link';
import { Heading } from '@/components/ui/primitives';
import { routes, projectRoute } from '@/i18n/navigation';
import type { Project } from '@/lib/content/schema';

function PaperStack() {
  return (
    <svg className="work-art" viewBox="0 0 400 320" aria-hidden="true">
      <defs>
        <linearGradient id="sheet" x2="1" y2=".6">
          <stop stopColor="var(--surface)" />
          <stop offset="1" stopColor="var(--surface-muted)" />
        </linearGradient>
        <pattern id="ruling" width="6" height="6" patternUnits="userSpaceOnUse">
          <path d="M1 0V6" stroke="var(--muted)" strokeWidth=".75" />
        </pattern>
      </defs>
      {[3, 2, 1, 0].map((layer) => (
        <g key={layer} transform={`translate(200 ${112 + layer * 31}) scale(1 .56) rotate(-35)`}>
          <rect
            x="-134"
            y="-98"
            width="268"
            height="196"
            rx="14"
            fill="var(--muted)"
            transform="translate(-2 3)"
          />
          <rect
            x="-134"
            y="-98"
            width="268"
            height="196"
            rx="14"
            fill="url(#sheet)"
            stroke="var(--control-border)"
            strokeWidth="1.5"
          />
          {!layer && (
            <>
              <rect x="-118" y="-82" width="236" height="164" fill="url(#ruling)" rx="6" />
              <circle r="53" fill="var(--foreground)" />
              <path
                fill="var(--surface)"
                fillRule="evenodd"
                transform="translate(-36 -36) scale(1.125)"
                d={monogram}
              />
            </>
          )}
        </g>
      ))}
    </svg>
  );
}

export async function WorkIndex({ projects }: { projects: readonly Project[] }) {
  const t = await getTranslations('Work');
  const locale = await getLocale();
  if (!projects.length)
    return (
      <section className="work-empty work-surface">
        <div>
          <Heading level={1}>{t('title')}</Heading>
          <p>{t('empty')}</p>
          <Link href={routes.Home} variant="nav">
            <ArrowLeft size={18} aria-hidden="true" />
            {t('home')}
          </Link>
        </div>
        <PaperStack />
      </section>
    );
  return (
    <div className="work-index">
      <Heading level={1}>{t('title')}</Heading>
      <ul className="work-grid">
        {projects.map(({ slug, translations, stack, cover, featured, period, role }, index) => {
          const copy = translations[locale];
          return (
            <li key={slug} className={`work-surface work-entry${featured ? ' featured' : ''}`}>
              {cover && (
                <div className="work-thumbnail">
                  <MediaImage
                    {...cover}
                    alt={copy.coverAlt!}
                    loading={index === 0 ? 'eager' : 'lazy'}
                    sizes="(max-width: 760px) 100vw, (max-width: 1200px) 55vw, 630px"
                  />
                </div>
              )}
              <div className="work-caption">
                {(featured || period) && (
                  <div className="work-label">
                    {featured && (
                      <span>
                        <BrandMark size={20} />
                        {t('featured')}
                      </span>
                    )}
                    {period && <span>{period}</span>}
                  </div>
                )}
                <h2>
                  <Link variant="nav" href={projectRoute(slug)}>
                    <span>{copy.title}</span>
                    <ArrowUpRight aria-hidden="true" />
                  </Link>
                </h2>
                <p>{copy.summary}</p>
                {(copy.role || role) && <p className="work-role">{copy.role ?? role}</p>}
                {stack.length > 0 && (
                  <div className="work-tags">
                    {stack.map((name, i) => (
                      <span key={i}>{name}</span>
                    ))}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
