import type { ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { projectRoute, routes, type Section } from '@/i18n/navigation';
import { Card, Heading, Tag } from '@/components/ui/primitives';
import { Dialog } from '@/components/ui/dialog';
import { Link } from '@/components/ui/link';
import { SiteShell } from './site-shell';
import { PreviewArt } from './preview-art';

type Props = { children?: ReactNode } & (
  | { section: Section; description?: string }
  | { section: 'Detail'; slug: string; title: string; description: string }
);

export async function RouteShell(props: Props) {
  const { section, children } = props;
  const href = section === 'Detail' ? projectRoute(props.slug) : routes[section];
  const nav = await getTranslations('Navigation');
  const preview = await getTranslations('Preview');
  const t = await getTranslations(section === 'Detail' ? 'Work' : section);
  return (
    <SiteShell section={section} href={href}>
      <Card className="preview-card">
        <div className="preview-copy">
          <Tag>{nav('preview')}</Tag>
          <Heading level={1}>{section === 'Detail' ? props.title : t('title')}</Heading>
          <p className="preview-description">{props.description ?? t('description')}</p>
          {children}
          <div className="preview-actions">
            {section !== 'Work' && (
              <Link href={routes.Work} variant="primary">
                {nav('viewWork')} <ArrowRight size={18} aria-hidden="true" />
              </Link>
            )}
            <Dialog
              trigger={preview('trigger')}
              title={preview('title')}
              closeLabel={preview('close')}
            >
              <p className="mt-4 text-muted">{preview('body')}</p>
            </Dialog>
          </div>
        </div>
        <PreviewArt />
      </Card>
    </SiteShell>
  );
}
