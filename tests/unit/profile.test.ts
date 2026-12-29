import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import { expect, it } from 'vitest';
import { profileSchema } from '../../src/lib/content/schema';
import { localProfile, portraitFiles } from '../../src/lib/content/profile';
import raw from '../../src/content/profile/profile.json';
const data = profileSchema.parse(raw);

const minimal = { displayName: 'Test', skills: [], links: [] };

it('keeps both approved social cards at the advertised size', async () => {
  for (const locale of ['en', 'ru']) {
    const meta = await sharp(`public/images/vb-bento-${locale}.png`).metadata();
    expect([meta.format, meta.width, meta.height, meta.exif, meta.xmp]).toEqual([
      'png',
      1200,
      630,
      undefined,
      undefined,
    ]);
  }
});

it('supports missing optional profile fields and shared display names', () => {
  expect(localProfile(null, 'ru')).toBeNull();
  const p = profileSchema.parse(minimal);
  for (const l of ['ru', 'en'] as const) {
    const owner = localProfile(p, l);
    expect(owner?.displayName).toBe('Test');
    expect(owner?.story).toBeUndefined();
    expect(owner?.portrait).toBeUndefined();
    expect(owner?.email).toBeUndefined();
  }
});

it.each([
  'mailto:test@example.org',
  'test@example.org?cc=other@example.org',
  'test@example.org\r\nBcc: other@example.org',
  'test%0a@example.org',
  'invalid',
])('rejects unsafe or invalid mailbox %s', (email) => {
  expect(profileSchema.safeParse({ ...minimal, email }).success).toBe(false);
});

it('rejects partial translations, ambiguous site stack and invalid portrait references', () => {
  for (const fields of [
    { displayName: { en: 'Test' } },
    { story: { en: data?.story?.en } },
    ...[[0], [300, 300], [400, 200], [768]].map((widths) => ({
      portrait: { ...data?.portrait, widths },
    })),
    { siteStack: ['React', 'React'] },
    { aboutPortrait: { ...data?.aboutPortrait, src: '/images/../private.png' } },
  ])
    expect(profileSchema.safeParse({ ...minimal, ...fields }).success).toBe(false);
});

it('serves dimensioned portrait derivatives without private metadata', async () => {
  for (const item of [data?.portrait, data?.aboutPortrait]) {
    if (!item) throw new Error('Missing approved portrait');
    const { fallback, avif } = portraitFiles(item);
    expect(avif.length).toBe(item === data?.aboutPortrait ? fallback.length : 0);
    for (const file of avif) {
      const meta = await sharp('public' + file.src).metadata();
      expect([meta.format, meta.compression, meta.width, meta.height]).toEqual([
        'heif',
        'av1',
        file.width,
        file.height,
      ]);
      for (const field of [meta.exif, meta.iptc, meta.xmp, meta.icc]) expect(field).toBeUndefined();
    }
    for (const file of fallback) {
      const buf = await readFile('public' + file.src);
      expect(buf.toString('ascii', 12, 16)).toBe('VP8L');
      const m = await sharp(buf).metadata();
      expect([m.width, m.height, m.format]).toEqual([file.width, file.height, 'webp']);
      for (const field of [m.exif, m.iptc, m.xmp, m.icc]) expect(field).toBeUndefined();
    }
  }
});
