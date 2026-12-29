import { createNavigation } from 'next-intl/navigation';
import { routing } from './routing';

export const { Link, getPathname } = createNavigation(routing);
export type Route = Parameters<typeof getPathname>[0]['href'];

export const projectRoute = (slug: string) =>
  ({ pathname: '/work/[slug]', params: { slug } }) as const satisfies Route;

export const routes = {
  Home: '/',
  Work: '/work',
  About: '/about',
  Contact: '/contact',
  Privacy: '/privacy',
  Cookies: '/cookies',
  NotFound: undefined,
} as const satisfies Record<string, Route | undefined>;

export type Section = keyof typeof routes;
