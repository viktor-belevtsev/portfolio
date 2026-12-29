import { getLocale, getTranslations } from 'next-intl/server';
import { Preferences } from '../layout/preferences';
import { SiteShell } from '../layout/site-shell';
import { Link } from '../ui/link';
import { routes } from '@/i18n/navigation';
import { noticesPublished } from '@/content/generated/notices.json';
import { policies } from '@/content/policies';

export async function Policy({ section }: { section: 'Privacy' | 'Cookies' }) {
  const copy = policies[await getLocale()];
  const pref = await getTranslations('Preferences');
  const other = section === 'Privacy' ? 'Cookies' : 'Privacy';
  return (
    <SiteShell section={section} href={routes[section]}>
      <article className="legal-page">
        {!noticesPublished && <small>{copy.draft}</small>}
        <h1 className="ui-heading">{(await getTranslations(section))('title')}</h1>
        {section === 'Privacy' ? (
          <>
            <p>{copy.updated}</p>
            {copy.privacy.map(([title, ...paragraphs]) => (
              <section key={title}>
                <h2>{title}</h2>
                {paragraphs.map((text) => (
                  <p key={text}>{text}</p>
                ))}
              </section>
            ))}
            <section>
              <h2>{copy.contact}</h2>
              <p>
                {copy.request} <a href={'mailto:' + copy.email}>{copy.email}</a>.
              </p>
            </section>
          </>
        ) : (
          <>
            <p>{copy.intro}</p>
            <table className="storage-table">
              <thead>
                <tr>
                  {copy.columns.map((c) => (
                    <th key={c} scope="col">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {copy.rows.map(([purpose, duration]) => (
                  <tr key={purpose}>
                    <th scope="row">{purpose}</th>
                    <td>{duration}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p>{copy.usage}</p>
            <p>{copy.controls}</p>
            <Preferences
              labels={{
                title: pref('title'),
                info: pref('info'),
                reset: pref('reset'),
                done: pref('done'),
                error: pref('error'),
                close: pref('close'),
              }}
            />
          </>
        )}
        <Link href={routes[other]}>{(await getTranslations(other))('title')}</Link>
      </article>
    </SiteShell>
  );
}
