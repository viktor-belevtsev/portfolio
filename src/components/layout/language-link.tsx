'use client';

import { useSyncExternalStore } from 'react';
import { Globe } from 'lucide-react';
import type { Locale } from '@/i18n/routing';
import { selectionKey } from '@/i18n/preference';

type Props = { href: string; locale: Locale; label: string };

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange);
  window.addEventListener('popstate', onChange);
  return () => {
    window.removeEventListener('hashchange', onChange);
    window.removeEventListener('popstate', onChange);
  };
}

function locationSuffix() {
  const { search, hash } = window.location;
  // Do not transfer focus to the brand link when changing languages.
  return search + (hash === '#top' ? '' : hash);
}

export function LanguageLink({ href, locale, label }: Props) {
  // Static HTML links to the equivalent page. Preserve the browser-only suffix after hydration.
  const suffix = useSyncExternalStore(subscribe, locationSuffix, () => '');
  const explicit = locale === 'en' && href !== '/404' ? '/en' + (href === '/' ? '' : href) : href;
  const destination = (tail: string) =>
    explicit +
    '?' +
    selectionKey +
    '=' +
    locale +
    (tail.startsWith('?') ? '&' + tail.slice(1) : tail);
  return (
    <a
      className="ui-link language-link"
      href={destination(suffix)}
      rel="nofollow"
      hrefLang={locale}
      lang={locale}
      onClick={(event) => {
        // A fragment jump can precede the asynchronous hashchange notification.
        const current = locationSuffix();
        if (current !== suffix) event.currentTarget.href = destination(current);
        // Back must refer to explicit English even after the visitor has saved Russian.
        if (
          locale === 'ru' &&
          !event.metaKey &&
          !event.ctrlKey &&
          !event.shiftKey &&
          !event.altKey
        ) {
          const path = window.location.pathname;
          if (path !== '/en' && !path.startsWith('/en/')) {
            // This changes only the outgoing history entry. Asking the App Router to
            // navigate here would start a second transition after a fragment jump.
            History.prototype.replaceState.call(
              history,
              history.state,
              '',
              '/en' + (path === '/' ? '' : path) + current,
            );
          }
        }
      }}
    >
      <Globe aria-hidden="true" size={17} strokeWidth={1.75} />
      {label}
    </a>
  );
}
