import type { Metadata } from 'next';
import { RouteProgress } from '@/components/layout/route-progress';
import { BrandAssembly } from '@/components/ui/skeleton';
import { themeKey } from '@/lib/storage';
import localFont from 'next/font/local';
import { notFound } from 'next/navigation';
import { hasLocale, NextIntlClientProvider } from 'next-intl';
import { ThemeProvider } from 'next-themes';
import { routing } from '@/i18n/routing';
import '@/styles/globals.css';

const plex = localFont({
  src: [
    { path: '../fonts/IBMPlexMono-Regular.woff2', weight: '400' },
    { path: '../fonts/IBMPlexMono-Medium.woff2', weight: '500' },
    { path: '../fonts/IBMPlexMono-SemiBold.woff2', weight: '600' },
  ],
  variable: '--font-plex',
  display: 'swap',
  adjustFontFallback: false,
});

export const metadata: Metadata = {
  robots: { index: false, follow: false },
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: '16x16 32x32 48x48' },
      { url: '/images/vb.svg', type: 'image/svg+xml', sizes: 'any' },
    ],
  },
};

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export default async function LocaleLayout({ children, params }: LayoutProps<'/[locale]'>) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();

  return (
    <html lang={locale} suppressHydrationWarning>
      <body className={plex.variable}>
        <div className="site-intro" aria-hidden="true">
          <BrandAssembly />
        </div>
        <RouteProgress />
        <ThemeProvider
          attribute="data-theme"
          storageKey={themeKey}
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <NextIntlClientProvider locale={locale} messages={null}>
            {children}
          </NextIntlClientProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
