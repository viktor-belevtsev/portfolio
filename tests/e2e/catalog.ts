import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { metadataSchema, translationSchema, profileSchema } from '../../src/lib/content/schema';

// Derive expectations independently from the source, not the generated route file.
const folder = join(process.cwd(), 'src/content/projects');
export const projects = readdirSync(folder, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map(({ name: slug }) => {
    const json = (file: string) =>
      JSON.parse(readFileSync(join(folder, slug, file + '.json'), 'utf8'));
    return {
      slug,
      ...metadataSchema.parse(json('project')),
      en: translationSchema.parse(json('en')),
      ru: translationSchema.parse(json('ru')),
    };
  });
export const published = projects.filter((p) => p.status === 'published');

export const profile = profileSchema.parse(
  JSON.parse(readFileSync(join(folder, '../profile/profile.json'), 'utf8')),
);

// Expected build mode, independent of the application's generated manifest.
export const noticesPublished =
  JSON.parse(readFileSync(join(folder, '../notice-release.json'), 'utf8')).status === 'published';
export const noticesVisible =
  noticesPublished ||
  (!process.env.VERCEL &&
    process.env.VERCEL_ENV === 'preview' &&
    process.env.LOCAL_NOTICE_REVIEW === '1');
export const expectIndexing =
  noticesPublished &&
  process.env.VERCEL_ENV === 'production' &&
  new URL(process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost').origin ===
    'https://belevtsev.com';
export const expectedRobots = expectIndexing ? 'index, follow' : 'noindex, nofollow';
