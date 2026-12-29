import createMiddleware from 'next-intl/middleware';
import { NextResponse, type NextRequest } from 'next/server';
import { hasLocale } from 'next-intl';
import { routing } from './i18n/routing';
import { preferenceCookie, preferredLocale, selectionKey } from './i18n/preference';
import { secureDocument } from './lib/security/document';
import { productionOrigin } from './lib/env/public';
import { noticesVisible } from './content/generated/notices.json';
import params from './content/generated/params.json';

const localize = createMiddleware(routing);
const publicPaths = new Set(
  Object.keys(routing.pathnames).flatMap((template) =>
    template.includes('[slug]')
      ? params.map(({ slug }) => template.replace('[slug]', slug))
      : [template],
  ),
);

if (!noticesVisible) {
  publicPaths.delete('/privacy');
  publicPaths.delete('/cookies');
}

function negotiated(response: NextResponse) {
  response.headers.append('Vary', 'Accept-Language, Cookie');
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}

export default function proxy(request: NextRequest) {
  const response = routeRequest(request);
  if (response.headers.has('location')) {
    response.headers.set(
      'Content-Security-Policy',
      "default-src 'none'; base-uri 'none'; frame-ancestors 'none'",
    );
  }
  return response;
}

function routeRequest(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const redirectHost = /^(?:www\.belevtsev\.com|portfolio-alias\.example\.org)\.?(?::\d+)?$/i.test(
    request.headers.get('host') ?? '',
  );
  if (redirectHost || (pathname !== '/' && pathname.endsWith('/'))) {
    const target = new URL(redirectHost ? productionOrigin : request.url);
    target.pathname = pathname.replace(/\/+$/, '') || '/';
    target.search = search;
    return NextResponse.redirect(target, 308);
  }
  const prefix = pathname.split('/')[1];
  const prefixed = hasLocale(routing.locales, prefix);
  const route = prefixed ? pathname.slice(prefix.length + 1) || '/' : pathname;
  const locale = prefixed ? prefix : routing.defaultLocale;
  const headers = request.headers;
  const documentRequest =
    !headers.has('rsc') &&
    !headers.has('next-router-prefetch') &&
    !/prefetch/i.test(headers.get('sec-purpose') ?? headers.get('purpose') ?? '');
  const preferred = preferredLocale(
    request.cookies.get(preferenceCookie)?.value,
    headers.get('accept-language'),
  );

  // Only an intentional first-party navigation may store a language, never a shared URL or prefetch.
  if (
    (publicPaths.has(route) || route === '/404') &&
    documentRequest &&
    request.method === 'GET' &&
    headers.get('sec-fetch-site') === 'same-origin' &&
    headers.get('sec-fetch-mode') === 'navigate' &&
    request.nextUrl.searchParams.get(selectionKey) === locale
  ) {
    const target = new URL(request.url);
    target.search = target.search
      .slice(1)
      .split('&')
      .filter((pair) => !new URLSearchParams(pair).has(selectionKey))
      .join('&');
    // Keep the explicit English escape when the browser might refuse the override.
    if (locale === 'en' && preferred === 'en') target.pathname = route;
    const response = negotiated(NextResponse.redirect(target, 303));
    response.cookies.set(preferenceCookie, locale, {
      httpOnly: true,
      secure: request.nextUrl.protocol === 'https:',
      sameSite: 'lax',
      maxAge: 60 * 60 * 24 * 365,
      path: '/',
    });
    return response;
  }

  if (publicPaths.has(route)) {
    const path = '/' + locale + (route === '/' ? '' : route);
    if (locale === 'ru') return secureDocument(localize(request), path);
    if (preferred === 'ru' && documentRequest && ['GET', 'HEAD'].includes(request.method)) {
      if (prefixed) return secureDocument(negotiated(NextResponse.next()), path);
      const target = new URL(request.url);
      target.pathname = '/ru' + (route === '/' ? '' : route);
      return negotiated(NextResponse.redirect(target));
    }
    return secureDocument(negotiated(localize(request)), path);
  }

  // Next.js #99287 leaves notFound() blank without JS. Serve real HTML with a 404 status.
  const missing = '/' + locale + '/404';
  return secureDocument(
    NextResponse.rewrite(new URL(missing, request.url), { status: 404 }),
    missing,
  );
}

export const config = {
  matcher: [
    '/((?!api(?:/|$)|_next(?:/|$)|_vercel(?:/|$)|images(?:/|$)|favicon\\.ico$|robots\\.txt$|third-party-notices\\.txt$|sitemap\\.xml$).*)',
    {
      source: '/:path*',
      has: [
        {
          type: 'host',
          value: '(?:www\\.belevtsev\\.com|portfolio-alias\\.example\\.org)\\.?',
        },
      ],
    },
    '/(.+/)',
  ],
};
