import type { Locale } from '@/i18n/routing';
import type { Portrait, Profile } from './schema';

export function portraitFiles({ src, width, height, widths, avif }: Portrait) {
  const variants = (widths ?? []).map((w) => ({
    src: src.replace(/\.webp$/, `-${w}.webp`),
    width: w,
    height: Math.round((height * w) / width),
  }));
  const webp = [...variants, { src, width, height }];
  return {
    fallback: webp,
    avif: avif ? webp.map((file) => ({ ...file, src: file.src.replace(/\.webp$/, '.avif') })) : [],
  };
}

export function portraitProps(portrait: Portrait) {
  const { src, width, height, widths } = portrait;
  const { fallback, avif } = portraitFiles(portrait);
  const candidates = (files: typeof fallback) =>
    files.map((file) => `${file.src} ${file.width}w`).join(', ');
  return {
    src,
    width,
    height,
    sourceSet: widths ? candidates(fallback) : undefined,
    avifSourceSet: avif.length ? candidates(avif) : undefined,
  };
}

export function localProfile(profile: Profile, locale: Locale) {
  if (!profile) return null;
  const { displayName, story, ...shared } = profile;
  return {
    ...shared,
    displayName: typeof displayName === 'string' ? displayName : displayName[locale],
    story: story?.[locale],
  };
}

export type LocalProfile = ReturnType<typeof localProfile>;
