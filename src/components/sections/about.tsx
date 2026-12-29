import { ArrowRight } from 'lucide-react';
import { Link } from '@/components/ui/link';
import { routes } from '@/i18n/navigation';
import { MediaImage } from '@/components/ui/media-image';
import { getTranslations } from 'next-intl/server';
import { Heading } from '@/components/ui/primitives';
import { portraitProps, type LocalProfile } from '@/lib/content/profile';
import { SiteStack } from './mosaic-art';

export async function AboutProfile({ owner }: { owner: LocalProfile }) {
  const t = await getTranslations('Mosaic');
  const nav = await getTranslations('Navigation');
  const about = await getTranslations('About');
  const portrait = owner?.aboutPortrait ?? owner?.portrait;
  const story = owner?.story;
  return (
    <article className="about-grid">
      <div className="about-person">
        {portrait && owner && (
          <MediaImage
            {...portraitProps(portrait)}
            alt={t('portrait', { name: owner.displayName })}
            sizes="(min-width:64rem) min(472px, (100vw - 6.25rem) * 3 / 7), (min-width:46rem) calc((100vw - 4.25rem) * 3 / 7), (min-width:40rem) calc(100vw - 3rem), calc(100vw - 2rem)"
            loading="eager"
          />
        )}
        <div>
          <p>{owner?.displayName ?? about('title')}</p>
          {story && (
            <p>
              {story.role} · {story.arrangement}
            </p>
          )}
          <Link href={routes.Work} variant="text">
            {nav('viewWork')}
            <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </div>
      </div>
      <div className="about-story">
        <Heading level={1}>{story?.heading ?? about('title')}</Heading>
        {story?.bio.map((text, i) => (
          <p key={i}>{text}</p>
        ))}
      </div>
      {owner?.siteStack && (
        <section className="about-tools tile">
          <h2>{t('stack')}</h2>
          <SiteStack tools={owner.siteStack} expanded />
        </section>
      )}
      {story && (
        <section className="about-next tile">
          <h2>{story.nextTitle}</h2>
          <p>{story.next}</p>
        </section>
      )}
    </article>
  );
}
