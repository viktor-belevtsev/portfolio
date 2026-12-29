import { z } from 'zod';
import type { Locale } from '../../i18n/routing';
import { locales } from '../../i18n/locales.ts';

const text = z.string().trim().min(1);
const id = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/, 'Expected a stable identifier');
export const slugSchema = z
  .string()
  .max(80)
  .refine(
    (value) => !/^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/i.test(value),
    'Reserved Windows filename',
  )
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase ASCII words separated by single hyphens');
export const linkSchema = z
  .string()
  .regex(/^https:\/\/[^\s\\]+$/)
  .pipe(z.url({ protocol: /^https$/ }))
  .refine((value) => {
    const url = new URL(value);
    return !url.username && !url.password;
  }, 'Use an HTTPS URL without embedded credentials');

const image = z.strictObject({
  src: z
    .string()
    .regex(
      /^\/images\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.(?:png|jpg|jpeg|webp|avif)$/,
      'Expected a local raster image under /images/',
    ),
  width: z.int().positive(),
  height: z.int().positive(),
});

function unique(values: string[], ctx: z.RefinementCtx, field: string) {
  const seen = new Set<string>();
  values.forEach((value, index) => {
    if (seen.has(value))
      ctx.addIssue({
        code: 'custom',
        path: [index, field],
        message: `Duplicate ${field}: ${value}`,
      });
    seen.add(value);
  });
}

export const projectImage = image.extend({
  src: z.union([
    image.shape.src,
    z.string().regex(/^media\/[a-zA-Z0-9_-]+\.(?:png|jpg|jpeg|webp|avif)$/),
  ]),
});

const portrait = image
  .extend({
    widths: z.array(z.int().positive()).min(1).optional(),
    avif: z.literal(true).optional(),
  })
  .refine(({ avif, widths }) => !avif || !!widths, 'AVIF requires responsive WebP fallbacks')
  .refine(
    ({ src, width, widths }) =>
      !widths ||
      (src.endsWith('.webp') &&
        widths.every((w, i) => w < width && (i === 0 || w > widths[i - 1]))),
    'Expected increasing WebP widths smaller than the primary portrait',
  );

export type Portrait = z.infer<typeof portrait>;

const story = z.strictObject({
  greeting: text,
  role: text,
  arrangement: text,
  intro: text,
  heading: text,
  bio: z.array(text).min(1),
  nextTitle: text,
  next: text,
});

export const profileSchema = z
  .strictObject({
    displayName: z.union([text, z.strictObject({ en: text, ru: text })]),
    story: z.strictObject({ en: story, ru: story }).optional(),
    email: z
      .email()
      .regex(/^[\w.+-]+@[\w.-]+$/)
      .optional(),
    aboutPortrait: portrait.optional(),
    siteStack: z
      .array(text)
      .min(1)
      .refine((items) => new Set(items).size === items.length, 'Duplicate site technology')
      .optional(),
    portrait: portrait.optional(),
    skills: z
      .array(z.strictObject({ id, technologies: z.array(text).min(1) }))
      .superRefine((skills, ctx) =>
        unique(
          skills.map((skill) => skill.id),
          ctx,
          'id',
        ),
      ),
    links: z.array(z.strictObject({ kind: text, url: linkSchema })),
  })
  .nullable();

export const metadataSchema = z.strictObject({
  id,
  featured: z.boolean(),
  order: z.int(),
  status: z.enum(['draft', 'published']),
  stack: z.array(text),
  role: text.optional(),
  period: text.optional(),
  links: z.array(z.strictObject({ kind: z.enum(['repo', 'demo']), url: linkSchema })),
  cover: projectImage.extend({ fit: z.enum(['cover', 'contain']).optional() }).optional(),
  screenshots: z.array(projectImage).min(1).optional(),
});
export const translationSchema = z.strictObject({
  title: text,
  summary: text,
  coverAlt: text.optional(),
  category: text.optional(),
  captions: z.array(text).min(1).optional(),
  screenshotAlts: z.array(text).min(1).optional(),
  role: text.optional(),
});
const translation = translationSchema.extend({ bodyPath: text });
const translations = z.strictObject({ en: translation, ru: translation } satisfies Record<
  Locale,
  typeof translation
>);

export const projectSchema = metadataSchema
  .extend({ slug: slugSchema, translations })
  .superRefine((project, ctx) => {
    if (
      Boolean(project.translations.en.role) !== Boolean(project.translations.ru.role) ||
      (project.role && project.translations.en.role)
    )
      ctx.addIssue({
        code: 'custom',
        path: ['translations'],
        message: 'Use one shared role or a translated role in both languages',
      });
    const { en, ru } = project.translations;
    if (
      Boolean(en.category) !== Boolean(ru.category) ||
      Boolean(en.captions) !== Boolean(ru.captions)
    )
      ctx.addIssue({
        code: 'custom',
        message: 'Translate categories and captions in both languages',
      });
    for (const locale of locales) {
      const captions = project.translations[locale].captions;
      if (captions && captions.length !== project.screenshots?.length)
        ctx.addIssue({ code: 'custom', message: 'Supply exactly one caption per screenshot' });
      if (project.screenshots?.length !== project.translations[locale].screenshotAlts?.length)
        ctx.addIssue({
          code: 'custom',
          path: ['translations', locale, 'screenshotAlts'],
          message: 'Supply one localized description per screenshot',
        });
      const copy = project.translations[locale];
      if (Boolean(project.cover) !== Boolean(copy.coverAlt))
        ctx.addIssue({
          code: 'custom',
          path: ['translations', locale, 'coverAlt'],
          message: 'Provide alt text exactly when a cover is present',
        });
      if (copy.bodyPath !== `${project.slug}/${locale}.mdx`)
        ctx.addIssue({
          code: 'custom',
          path: ['translations', locale, 'bodyPath'],
          message: 'Body must match project and locale',
        });
    }
  });

export const projectsSchema = z.array(projectSchema).superRefine((projects, ctx) => {
  for (const key of ['id', 'slug'] as const)
    unique(
      projects.map((project) => project[key]),
      ctx,
      key,
    );
});

export type Project = z.infer<typeof projectSchema>;
export type Profile = z.infer<typeof profileSchema>;

export function publishedProjects(projects: readonly Project[], featuredOnly = false) {
  return projects
    .filter((p) => p.status === 'published' && (!featuredOnly || p.featured))
    .sort((a, b) => a.order - b.order || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
}
