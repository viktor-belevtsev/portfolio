import type { ReactNode } from 'react';
import { ArrowUp, House, PanelsTopLeft, UserRound, Mail } from 'lucide-react';
import { getLocale, getTranslations } from 'next-intl/server';
import { getPathname, routes, type Route, type Section } from '@/i18n/navigation';
import { noticesVisible } from '@/content/generated/notices.json';
import { profile } from '@/content/generated/catalog';
import { localProfile, type LocalProfile } from '@/lib/content/profile';
import { Contact } from '@/components/sections/contact';
import { BrandMark } from '@/components/ui/brand';
import { Container } from '@/components/ui/primitives';
import { Link, SkipLink } from '@/components/ui/link';
import { BackToTop } from './back-to-top';
import { LanguageLink } from './language-link';
import { ThemeControl } from './theme-control';
import { ResponsiveNavigation } from './responsive-navigation';

type HeaderProps = { section: Section | 'Detail'; href: Route | undefined };

async function SiteHeader({ section, href, owner }: HeaderProps & { owner: LocalProfile }) {
  const nav = await getTranslations('Navigation');
  const brand = owner?.displayName ?? nav('brand');
  const theme = await getTranslations('Theme');
  const target = (await getLocale()) === 'en' ? 'ru' : 'en';
  const home = section === 'Home';
  const active = section === 'Detail' ? 'Work' : section;
  return (
    <header className="site-header">
      <Link id="top" variant="nav" href={routes.Home} className="site-brand" aria-label={brand}>
        <BrandMark />
        <span>{brand}</span>
      </Link>
      <ResponsiveNavigation label={nav('label')} openLabel={nav('open')} closeLabel={nav('close')}>
        {(
          [
            ['Home', 'home', House],
            ['Work', 'work', PanelsTopLeft],
            ['About', 'about', UserRound],
            ['Contact', 'contact', Mail],
          ] as const
        ).map(([page, key, Icon]) => (
          <Link
            key={page}
            title={home ? nav(key) : undefined}
            variant="nav"
            href={routes[page]}
            aria-current={
              active === page ? (section === 'Detail' ? 'location' : 'page') : undefined
            }
          >
            {home && <Icon aria-hidden="true" size={23} />}
            <span>{nav(key)}</span>
          </Link>
        ))}
      </ResponsiveNavigation>
      <div className="site-controls">
        <LanguageLink
          href={href ? getPathname({ href, locale: target }) : target === 'ru' ? '/ru/404' : '/404'}
          locale={target}
          label={nav('switchLanguage')}
        />
        <ThemeControl
          labels={{
            label: theme('label'),
            light: theme('light'),
            dark: theme('dark'),
            system: theme('system'),
          }}
        />
      </div>
    </header>
  );
}

async function SiteFooter({
  section,
  owner,
}: {
  section: HeaderProps['section'];
  owner: LocalProfile;
}) {
  const t = await getTranslations('Footer');
  const home = section === 'Home';
  const pref = await getTranslations('Preferences');
  const compact = !home && section !== 'About';
  const nav = await getTranslations('Navigation');
  const top = !home && (
    <BackToTop label={t('top')}>
      <ArrowUp aria-hidden="true" size={16} />
    </BackToTop>
  );
  return (
    <footer
      className={home ? 'mosaic-footer tile' : compact ? 'site-footer' : 'about-footer tile'}
      id="contact"
      tabIndex={-1}
    >
      {section !== 'Contact' && <Contact owner={owner} compact={compact} />}
      <div className="mosaic-credits">
        <span>{t('copyright', { name: owner?.displayName ?? nav('brand') })}</span>
        {top}
      </div>
      {noticesVisible && (
        <div className="legal-links">
          <Link variant="nav" href={routes.Privacy}>
            {pref('privacy')}
          </Link>
          <span aria-hidden="true">·</span>
          <Link variant="nav" href={routes.Cookies}>
            {pref('cookies')}
          </Link>
        </div>
      )}
    </footer>
  );
}

// Pages supply their route so the initial HTML includes the correct active link and language URL.
export async function SiteShell({ children, ...header }: HeaderProps & { children: ReactNode }) {
  const t = await getTranslations('Navigation');
  const owner = localProfile(profile, await getLocale());
  const home = header.section === 'Home';
  return (
    <Container className={home ? 'site-shell mosaic' : 'site-shell'}>
      <SkipLink label={t('skip')} />
      <SiteHeader {...header} owner={owner} />
      <main id="content" tabIndex={-1} className="grid">
        {children}
      </main>
      <SiteFooter {...header} owner={owner} />
    </Container>
  );
}
