import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { expect, it, onTestFinished } from 'vitest';
import { generateContent } from '../../src/lib/content/generate';
import { loadContent, validateBody } from '../../src/lib/content/load';
import {
  profileSchema,
  projectSchema,
  projectsSchema,
  publishedProjects,
  slugSchema,
  linkSchema,
  type Project,
} from '../../src/lib/content/schema';
import meta from '../fixtures/content-fixture/project.json';
import en from '../fixtures/content-fixture/en.json';
import ru from '../fixtures/content-fixture/ru.json';

function fixture(slug = 'content-fixture'): Project {
  return projectSchema.parse({
    ...meta,
    slug,
    id: slug,
    translations: {
      en: { ...en, bodyPath: slug + '/en.mdx' },
      ru: { ...ru, bodyPath: slug + '/ru.mdx' },
    },
  });
}

it.each(['', 'a/b', 'a--b', 'UPPER', 'a b', '../x', '%2F', 'x_1', 'a-', 'проекты'])(
  'rejects unsafe slug %j',
  (slug) => {
    expect(slugSchema.safeParse(slug).success).toBe(false);
  },
);
it.each([
  'javascript:void(0)',
  '//example.org',
  'http://example.org',
  'https://user@example.org',
  'data:text/plain,x',
  'https://',
])('rejects unsafe URL %j', (url) => {
  expect(linkSchema.safeParse(url).success).toBe(false);
});
it('accepts HTTPS, empty content and an absent profile', () => {
  expect(linkSchema.parse('https://example.org/path')).toBe('https://example.org/path');
  expect(profileSchema.parse(null)).toBeNull();
  expect(publishedProjects(projectsSchema.parse([]))).toEqual([]);
});

it('validates required fields, status, links and shared metadata', () => {
  for (const patch of [
    { id: '' },
    { status: 'live' },
    { stack: undefined },
    { featured: 'yes' },
    { order: 1.1 },
    { links: [{ kind: 'demo', url: 'http://example.org' }] },
    { unrecognized: true },
  ])
    expect(projectSchema.safeParse({ ...fixture(), ...patch }).success).toBe(false);
});
it('keeps IDs and slugs unique across published and draft entries', () => {
  const first = fixture('one');
  expect(() =>
    projectsSchema.parse([first, { ...fixture('two'), id: first.id, status: 'published' }]),
  ).toThrow(/Duplicate id/);
  expect(() => projectsSchema.parse([first, { ...first, id: 'other' }])).toThrow(/Duplicate slug/);
});
it('validates both translations and binds the body to its locale', () => {
  const project = fixture();
  const { en, ru } = project.translations;
  for (const copy of [
    { en },
    { en, ru, fr: ru },
    { en, ru: { ...ru, summary: '  ' } },
    { en: { ...en, title: '' }, ru },
    { en, ru: { ...ru, bodyPath: en.bodyPath } },
  ])
    expect(projectSchema.safeParse({ ...project, translations: copy }).success).toBe(false);
});
it('requires image dimensions, local paths and matching alt text', () => {
  const project = fixture();
  const cover = { src: '/images/cover.png', width: 32, height: 16 };
  const translations = {
    en: { ...project.translations.en, coverAlt: 'Test' },
    ru: { ...project.translations.ru, coverAlt: 'Тест' },
  };
  expect(projectSchema.safeParse({ ...project, cover }).success).toBe(false);
  expect(projectSchema.safeParse({ ...project, cover, translations }).success).toBe(true);
  expect(
    projectSchema.safeParse({ ...project, cover: { ...cover, fit: 'contain' }, translations })
      .success,
  ).toBe(true);
  for (const patch of [
    { fit: 'stretch' },
    { width: 0 },
    { height: -1 },
    { height: 1.25 },
    { src: '/images/../file.png' },
    { src: 'https://example.org/image.png' },
  ])
    expect(
      projectSchema.safeParse({ ...project, translations, cover: { ...cover, ...patch } }).success,
    ).toBe(false);
});
it('rejects empty names and duplicate skill identifiers', () => {
  const skill = { id: 'test', technologies: ['test'] };
  const valid = { displayName: 'Test only', skills: [skill], links: [] };
  expect(profileSchema.safeParse(valid).success).toBe(true);
  expect(profileSchema.safeParse({ ...valid, displayName: ' ' }).success).toBe(false);
  expect(profileSchema.safeParse({ ...valid, skills: [skill, skill] }).success).toBe(false);
});
it('orders by order then slug, excludes all drafts, and filters featured items without mutation', () => {
  const a = { ...fixture('a'), status: 'published' as const, featured: true };
  const b = { ...fixture('b'), status: 'published' as const };
  const c = { ...fixture('c'), status: 'published' as const, order: -1 };
  const projects = [b, { ...fixture(), featured: true }, a, c];
  expect(publishedProjects(projects)).toEqual([c, a, b]);
  expect(publishedProjects(projects, true)).toEqual([a]);
  expect(projects[0]).toBe(b);
});
it.each([
  ' ',
  '# Extra page title',
  '[test](javascript:alert)',
  '<script>test</script>',
  '{1+1}',
  'import x from "remote"\n\nText',
  'Text <kbd onClick={foo}>x</kbd>',
  '![test](https://example.org/x.png)',
])('rejects unsupported or empty MDX %s', (source) => {
  expect(() => validateBody(source)).toThrow();
});

async function workspace() {
  const root = await mkdtemp(join(tmpdir(), 'portfolio-content-'));
  onTestFinished(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, 'src/content/profile'), { recursive: true });
  const folder = join(root, 'src/content/projects');
  await mkdir(folder);
  await writeFile(join(root, 'src/content/profile/profile.json'), 'null');
  return { root, folder };
}
it('loads an empty tree and checks local bilingual bodies including drafts', async () => {
  const { root, folder } = await workspace();
  expect(await loadContent(root)).toEqual({ profile: null, projects: [] });
  const dir = join(folder, 'content-fixture');
  await cp('tests/fixtures/content-fixture', dir, { recursive: true });
  const { projects } = await loadContent(root);
  expect(projects[0].translations.ru.title).toBe(ru.title);
  expect(publishedProjects(projects)).toEqual([]);
  await writeFile(join(dir, 'ru.mdx'), ' ');
  await expect(loadContent(root)).rejects.toThrow(/ru.mdx/);
  await writeFile(join(dir, 'ru.mdx'), 'Тест');
  await writeFile(join(dir, 'en.json'), '{}');
  await expect(loadContent(root)).rejects.toThrow(/en.json/);
});
it('verifies file existence and intrinsic image dimensions', async () => {
  const { root } = await workspace();
  const path = join(root, 'public/images');
  await mkdir(path, { recursive: true });
  const profile = {
    displayName: 'Test only',
    links: [],
    skills: [],
    portrait: { src: '/images/test.png', width: 2, height: 1 },
  };
  await writeFile(join(root, 'src/content/profile/profile.json'), JSON.stringify(profile));
  await expect(loadContent(root)).rejects.toThrow(/test.png/);
  for (const width of [1, 2]) {
    await sharp({ create: { width, height: 1, channels: 3, background: 'white' } })
      .png()
      .toFile(join(path, 'test.png'));
    if (width === 1) await expect(loadContent(root)).rejects.toThrow(/dimensions/);
    else expect((await loadContent(root)).profile).toEqual(profile);
  }
  await sharp({ create: { width: 2, height: 1, channels: 3, background: 'white' } })
    .jpeg()
    .toFile(join(path, 'test.png'));
  await expect(loadContent(root)).rejects.toThrow(/mismatched raster/);
});
it('generates only published slugs and both trusted imports, then removes stale routes on unpublish', async () => {
  const { root, folder } = await workspace();
  const dir = join(folder, 'content-fixture');
  await cp('tests/fixtures/content-fixture', dir, { recursive: true });
  const output = join(root, 'src/content/generated');
  for (const status of ['published', 'draft']) {
    await writeFile(join(dir, 'project.json'), JSON.stringify({ ...meta, status }));
    await generateContent(root);
    const params = JSON.parse(await readFile(join(output, 'params.json'), 'utf8'));
    const catalog = await readFile(join(output, 'catalog.ts'), 'utf8');
    if (status === 'published') {
      expect(params).toEqual([{ slug: 'content-fixture' }]);
      for (const locale of ['en', 'ru'])
        expect(catalog).toContain(`import('../projects/content-fixture/${locale}.mdx')`);
    } else {
      expect(params).toEqual([]);
      expect(catalog).not.toContain('content-fixture');
      expect(catalog).not.toContain(en.title);
    }
  }
});
it('pairs screenshots with both translations and rejects competing role sources', () => {
  const base = fixture();
  const image = { src: '/images/test.png', width: 80, height: 60 };
  const { en, ru } = base.translations;
  const project = {
    ...base,
    screenshots: [image],
    translations: {
      en: { ...en, role: 'Test', screenshotAlts: ['Test'] },
      ru: { ...ru, role: 'Тест', screenshotAlts: ['Тест'] },
    },
  };
  expect(projectSchema.safeParse(project).success).toBe(true);
  for (const patch of [
    { screenshots: undefined },
    { screenshots: [image, image] },
    { role: 'Other' },
    { translations: { ...project.translations, ru: { ...ru, screenshotAlts: ['Тест'] } } },
    { screenshots: [{ ...image, src: '/bad.png' }] },
  ])
    expect(projectSchema.safeParse({ ...project, ...patch }).success).toBe(false);
});
it('checks screenshot files even in a draft', async () => {
  const { root, folder } = await workspace();
  const dir = join(folder, 'sample');
  await cp('tests/fixtures/content-fixture', dir, { recursive: true });
  await writeFile(
    join(dir, 'project.json'),
    JSON.stringify({
      ...meta,
      screenshots: [{ src: '/images/absent.png', width: 12, height: 10 }],
    }),
  );
  await expect(loadContent(root)).rejects.toThrow(/absent.png/);
});
it.each(['en', 'ru'])('accepts technical MDX in %s', async (locale) => {
  const source = await readFile('tests/fixtures/technical-' + locale + '.mdx', 'utf8');
  expect(() => validateBody(source)).not.toThrow();
});
it.each([
  '[x](http://example.org)',
  '![test](/images/asset.png)',
  'Test <img src="x"/>',
  '| Test |\n| --- |\n| {1+2} |',
  '| Test |\n| --- |\n| [x](javascript:bad) |',
])('keeps restricted MDX out of prose and tables %s', (source) => {
  expect(() => validateBody(source)).toThrow();
});
