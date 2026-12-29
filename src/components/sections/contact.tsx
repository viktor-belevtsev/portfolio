import { ArrowUpRight, Mail } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import type { LocalProfile } from '@/lib/content/profile';

export async function Contact({ owner, compact }: { owner: LocalProfile; compact: boolean }) {
  const t = await getTranslations('Footer');
  if (!owner || !(owner.email || owner.links.length))
    return <p className="contact-empty">{t('empty')}</p>;
  return (
    <>
      {!compact && (
        <div className="contact-copy">
          <h2>{t('title')}</h2>
          <p>{t('invitation')}</p>
        </div>
      )}
      <ul className="contact-actions">
        {owner.email && (
          <li>
            <a href={'mailto:' + owner.email} className="ui-link contact-email">
              <Mail size={18} aria-hidden="true" />
              <span>
                <span className="sr-only">{t('email')} </span>
                {owner.email}
              </span>
            </a>
          </li>
        )}
        {owner.links.map(({ kind, url }) => (
          <li key={url}>
            <a className="ui-link" href={url} rel="noreferrer">
              {kind}
              <ArrowUpRight size={17} aria-hidden="true" />
            </a>
          </li>
        ))}
      </ul>
    </>
  );
}
