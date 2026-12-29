import 'server-only';
import { z } from 'zod';
import { approvedOrigins, parsePublicEnv } from './public';

// Optional services stay disabled. Only explicitly declared server settings are read.
const deployment = z.enum(['development', 'preview', 'production']).optional();
const target = deployment.parse(process.env.VERCEL_ENV);
export const publicEnv = parsePublicEnv(process.env.NEXT_PUBLIC_SITE_URL, target === 'production');
export const canonicalOrigin =
  target === 'production' && approvedOrigins.includes(publicEnv.siteUrl)
    ? publicEnv.siteUrl
    : undefined;
