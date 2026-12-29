import { readFile, readdir, realpath } from 'node:fs/promises';
import { join, sep } from 'node:path';
import { createProcessor } from '@mdx-js/mdx';
import remarkGfm from 'remark-gfm';
import sharp from 'sharp';
import { z } from 'zod';
import { portraitFiles } from './profile.ts';
import { locales } from '../../i18n/locales.ts';
import {
  linkSchema,
  metadataSchema,
  profileSchema,
  projectSchema,
  projectsSchema,
  slugSchema,
  translationSchema,
  type Project,
} from './schema.ts';

async function json<T>(path: string, schema: z.ZodType<T>): Promise<T> {
  const source = await readFile(path, 'utf8');
  let data: unknown;
  try {
    data = JSON.parse(source);
  } catch {
    throw new Error(`${path}: invalid JSON`);
  }
  const result = schema.safeParse(data);
  if (!result.success) throw new Error(`${path}: ${z.prettifyError(result.error)}`);
  return result.data;
}

async function checkImage(root: string, image: Project['cover'], folder?: string) {
  if (!image) return;
  const local = folder && image.src.startsWith('media/');
  const base = local
    ? join(await realpath(folder), 'media')
    : join(await realpath(root), 'public', 'images');
  const file = await realpath(join(local ? folder : join(root, 'public'), image.src));
  if (!file.startsWith(base + sep))
    throw new Error(`Image outside public/images or project media: ${image.src}`);
  const { width, height, format } = await sharp(await readFile(file)).metadata();
  const extension = image.src.split('.').pop();
  const expected = extension === 'jpg' ? 'jpeg' : extension === 'avif' ? 'heif' : extension;
  if (format !== expected) throw new Error('Unsupported or mismatched raster format: ' + image.src);
  if (width !== image.width || height !== image.height)
    throw new Error(`${image.src}: expected actual dimensions ${width}x${height}`);
}

const mdx = createProcessor({ remarkPlugins: [remarkGfm] });
export function validateBody(source: string) {
  const tree = mdx.parse(source);
  let hasText = false;
  function visit(node: typeof tree | (typeof tree.children)[number]) {
    if (node.type === 'text' && node.value.trim()) hasText = true;
    if (node.type === 'heading' && node.depth === 1)
      throw new Error('Use level two or lower. The page supplies the title.');
    if (node.type === 'link' || node.type === 'definition') {
      if (!linkSchema.safeParse(node.url).success)
        throw new Error('Use an HTTPS link without credentials');
    }
    const inline =
      node.type === 'mdxJsxTextElement' &&
      ['kbd', 'sup', 'sub', 'mark'].includes(node.name ?? '') &&
      node.attributes.length === 0;
    if (
      (node.type.startsWith('mdx') && !inline) ||
      node.type === 'html' ||
      node.type === 'image' ||
      node.type === 'imageReference'
    ) {
      throw new Error(`Unsupported MDX node: ${node.type}`);
    }
    if ('children' in node) node.children.forEach(visit);
  }
  visit(tree);
  if (!hasText) throw new Error('Expected nonempty case-study text');
}

export async function readProject(
  root: string,
  slug: string,
  folder = join(root, 'src/content/projects', slug),
) {
  const entries = await readdir(folder, { withFileTypes: true });
  const expected = new Set([
    'project.json',
    ...locales.flatMap((lang) => [lang + '.json', lang + '.mdx']),
  ]);
  for (const entry of entries) {
    if (entry.name === 'media' && entry.isDirectory()) continue;
    if (!expected.has(entry.name) || !entry.isFile())
      throw new Error(`Unexpected project file: ${slug}/${entry.name}`);
  }
  const meta = await json(join(folder, 'project.json'), metadataSchema);
  const translations = await Promise.all(
    locales.map(async (locale) => {
      const copy = await json(join(folder, locale + '.json'), translationSchema);
      const bodyPath = `${slug}/${locale}.mdx`;
      const source = await readFile(join(folder, locale + '.mdx'), 'utf8');
      try {
        validateBody(source);
        if (
          meta.status === 'published' &&
          (meta.id === 'replace-id' ||
            source.includes('Draft. Describe one decision') ||
            source.includes('Черновик. Опишите одно решение') ||
            source.includes('[REPLACE]') ||
            JSON.stringify(copy).includes('[REPLACE]'))
        )
          throw new Error('Replace the draft template before publishing');
      } catch (error) {
        throw new Error(`${bodyPath}: ${(error as Error).message}`, { cause: error });
      }
      return [locale, { ...copy, bodyPath }];
    }),
  );
  await checkImage(root, meta.cover, folder);
  for (const image of meta.screenshots ?? []) await checkImage(root, image, folder);
  const result = projectSchema.safeParse({
    ...meta,
    slug,
    translations: Object.fromEntries(translations),
  });
  if (!result.success) throw new Error(`${slug}: ${z.prettifyError(result.error)}`);
  return result.data;
}

export async function loadContent(root: string) {
  const profile = await json(join(root, 'src/content/profile/profile.json'), profileSchema);
  for (const portrait of [profile?.portrait, profile?.aboutPortrait]) {
    if (!portrait) continue;
    const { fallback, avif } = portraitFiles(portrait);
    await Promise.all([...fallback, ...avif].map((file) => checkImage(root, file)));
  }
  const entries = await readdir(join(root, 'src/content/projects'), { withFileTypes: true });
  const projects: Project[] = [];
  for (const entry of entries) {
    if (entry.name === '.gitkeep') continue;
    if (!entry.isDirectory() || !slugSchema.safeParse(entry.name).success)
      throw new Error(`Invalid project folder: ${entry.name}`);
    projects.push(await readProject(root, entry.name));
  }
  return { profile, projects: projectsSchema.parse(projects) };
}
