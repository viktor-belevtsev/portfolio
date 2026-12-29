import { mkdir, mkdtemp, writeFile, rm, readFile, readdir, realpath } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { it, expect, onTestFinished } from 'vitest';
import sharp from 'sharp';
import { createDraft } from '../../src/lib/content/author';
import { generateContent } from '../../src/lib/content/generate';
import { loadContent } from '../../src/lib/content/load';
import { highlight } from '../../src/lib/content/highlight';

async function workspace() {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'vb-cli-')));
  onTestFinished(() => rm(root, { recursive: true, force: true, maxRetries: 3 }));
  const folder = join(root, 'src/content/projects');
  await mkdir(folder, { recursive: true });
  await mkdir(join(root, 'src/content/profile'));
  await writeFile(join(root, 'src/content/profile/profile.json'), 'null');
  return { root, folder };
}
function input(values: Record<string, string | string[]> = {}) {
  const defaults: Record<string, string> = { Название: 'Site 26', Краткое: 'Text', Создать: 'да' };
  let count = 0;
  return async (label: string) => {
    if (++count > 40) throw Error('Too many prompts');
    const key = Object.keys(values).find((k) => label.startsWith(k));
    if (key) {
      const v = values[key];
      return typeof v === 'string' ? v : (v.shift() ?? '');
    }
    return defaults[label.split(' ')[0]] ?? '';
  };
}
it('validates bilingual drafts and keeps their media out of generated imports until publication', async () => {
  const { root, folder } = await workspace();
  await mkdir(join(root, '.tools/project-inbox'), { recursive: true });
  await sharp({ create: { width: 8, height: 4, channels: 3, background: '#eee' } })
    .webp()
    .toFile(join(root, '.tools/project-inbox/art.webp'));
  await sharp({ create: { width: 5, height: 7, channels: 3, background: '#222' } })
    .png()
    .toFile(join(root, '.tools/project-inbox/mobile.png'));
  await createDraft(
    root,
    input({
      Адрес: ['../oops', 'con', 'site-26'],
      Обложка: ['../art.webp', 'art.webp'],
      Описание: 'Cover',
      Категория: 'Web',
      'Ваша роль': 'Developer',
      Год: '2026',
      Сайт: ['https://name:pass@example.org', 'https://live.example.org/en'],
      Публичный: ['http://invalid', 'https://example.org'],
      Снимок: ['../unsafe.png', 'art.webp', 'mobile.png', ''],
      Выделить: 'да',
      Порядок: ['1.2', '2'],
    }),
  );
  const [project] = (await loadContent(root)).projects;
  expect(project).toMatchObject({
    slug: 'site-26',
    id: 'site-26',
    status: 'draft',
    featured: true,
    order: 2,
    cover: { width: 8, height: 4 },
    links: [
      { kind: 'demo', url: 'https://live.example.org/en' },
      { kind: 'repo', url: 'https://example.org' },
    ],
    period: '2026',
    screenshots: [{ src: 'media/mobile.png', width: 5, height: 7 }],
    translations: { en: { screenshotAlts: ['Cover'] }, ru: { screenshotAlts: ['Cover'] } },
  });
  for (const lang of ['en', 'ru']) {
    const article = await readFile(join(folder, 'site-26', lang + '.mdx'), 'utf8');
    expect(article).toEqual(await readFile(join('templates/project', lang + '.mdx'), 'utf8'));
    expect(article.match(/^## 0[1-8] — /gm)).toHaveLength(8);
  }
  const catalog = async () => {
    await generateContent(root);
    return readFile(join(root, 'src/content/generated/catalog.ts'), 'utf8');
  };
  expect(await catalog()).not.toContain('site-26');
  const file = join(folder, 'site-26/project.json');
  await writeFile(file, (await readFile(file, 'utf8')).replace('draft', 'published'));
  await expect(catalog()).rejects.toThrow(/Replace the draft/);
  for (const lang of ['en', 'ru'])
    await writeFile(join(folder, 'site-26', lang + '.mdx'), '## ' + lang + '\n\nExample text.');
  expect(await catalog()).toContain('../projects/site-26/media/art.webp');
});
it('never overwrites a slug or duplicate identifier', async () => {
  const { root, folder } = await workspace();
  await createDraft(root, input());
  for (const override of [
    { Адрес: 'new-site', Постоянный: 'site-26' },
    { Адрес: 'site-26', Постоянный: 'other' },
  ])
    await expect(createDraft(root, input(override))).rejects.toThrow(/уже занят/);
  expect(await readdir(folder)).toEqual(['site-26']);
});
it('cancels without leaving a project or a lock', async () => {
  const { root, folder } = await workspace();
  expect(await createDraft(root, input({ Создать: 'нет' }))).toBe(false);
  const signal = AbortSignal.abort();
  await expect(createDraft(root, input(), signal)).rejects.toThrow();
  await expect(createDraft(root, input({ Обложка: 'missing.webp' }))).rejects.toThrow();
  expect(await readdir(folder)).toEqual([]);
});
it.each([
  'js',
  'ts',
  'jsx',
  'tsx',
  'html',
  'css',
  'json',
  'bash',
  'powershell',
  'sql',
  'text',
  'unknown',
])('keeps fenced %s source intact', async (language) => {
  const code = '  <a> & "test"\n\tvalue\n';
  const { tokens, label } = await highlight(code, language);
  expect(tokens.map((line) => line.map((t) => t.content).join('')).join('\n')).toBe(code);
  expect(label === 'Text').toBe(['text', 'unknown'].includes(language));
});
it.each([
  ['js', 'javascript', 'const x = 1'],
  ['TS', 'typescript', 'const x: number = 1'],
  ['sh', 'bash', 'echo "$HOME"'],
  ['shell', 'bash', 'echo "$HOME"'],
  ['ps1', 'powershell', 'Write-Host $value'],
  ['pwsh', 'powershell', 'Write-Host $value'],
])('preserves both token palettes for %s', async (alias, language, code) => {
  const canonical = await highlight(code, language);
  expect(await highlight(code, alias)).toEqual(canonical);
  const styles = canonical.tokens.flat().map((token) => token.htmlStyle);
  expect(new Set(styles.map((style) => style?.color)).size).toBeGreaterThan(1);
  expect(new Set(styles.map((style) => style?.['--shiki-dark'])).size).toBeGreaterThan(1);
});

it('does not resolve unsupported or inherited names as grammar imports', async () => {
  const code = 'const x = 1';
  const fallback = await highlight(code);
  for (const lang of ['ada', 'constructor', '__proto__', '../langs/v']) {
    expect(await highlight(code, lang)).toEqual(fallback);
  }
});
