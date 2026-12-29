import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { productionOrigin } from '../src/lib/env/public.ts';
import sharp from 'sharp';

// Never edit the real catalog, copy local env files or write into an existing test build.
const mode = process.argv[2] ?? 'many';
assert(
  ['single', 'many', 'preview', 'legal'].includes(mode),
  'Expected single, many, preview or legal',
);
const pnpm = process.env.npm_execpath;
assert(pnpm, 'Run via pnpm test:catalog');
const parent = resolve('.tools');
mkdirSync(parent, { recursive: true });
const root = mkdtempSync(join(parent, 'catalog-'));
const origin = productionOrigin;
const many = mode === 'many';

function copyInputs() {
  const files = execFileSync(
    'git',
    [
      'ls-files',
      '-z',
      '--',
      'src',
      'tests',
      'public',
      'THIRD_PARTY_NOTICES.md',
      'package.json',
      'pnpm-lock.yaml',
      'pnpm-workspace.yaml',
      'next.config.ts',
      'postcss.config.mjs',
      'tsconfig.json',
      'playwright.config.ts',
    ],
    { encoding: 'utf8' },
  );
  for (const file of files.split('\0')) {
    if (!file || file.startsWith('src/content/projects/')) continue;
    assert(!/(^|\/)\.env(?:\.|$)/.test(file));
    const target = join(root, file);
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(file, target);
  }
}

async function pattern(n: number, width: number, height: number) {
  const src = '/images/pattern-' + n + '.png';
  await sharp({
    create: { width, height, channels: 3, background: ['#353535', '#999999', '#cccccc'][n] },
  })
    .png()
    .toFile(join(root, 'public', src));
  return { src, width, height };
}

async function makeCatalog() {
  const images = many
    ? await Promise.all([pattern(0, 1000, 700), pattern(1, 1240, 780), pattern(2, 1180, 720)])
    : [];
  for (const n of [1, 2, 3, 4]) {
    const id = 'sample-' + n;
    const dir = join(root, 'src/content/projects', id);
    mkdirSync(dir, { recursive: true });
    const save = (file: string, data: unknown) =>
      writeFileSync(join(dir, file + '.json'), JSON.stringify(data));
    const published = n === 1 || (many && n < 4);
    const cover = published && many && n !== 3;
    const gallery = cover && n === 1;
    save('project', {
      id,
      status: published ? 'published' : 'draft',
      order: n === 4 ? 0 : n,
      featured: n !== 2,
      stack: n === 2 ? [] : ['TypeScript', 'React', 'MDX'],
      period: n === 1 ? '2026' : undefined,
      links:
        n === 1
          ? [
              { kind: 'repo', url: 'https://example.org/source' },
              { kind: 'demo', url: 'https://example.org/demo' },
            ]
          : [],
      cover: cover ? { ...images[n % 3], fit: n === 1 ? 'contain' : undefined } : undefined,
      screenshots: gallery ? [images[0], images[2]] : undefined,
    });
    for (const locale of ['en', 'ru']) {
      const ru = locale === 'ru';
      const title =
        (ru ? 'Тестовый макет ' : 'Layout fixture ') +
        n +
        (n === 3
          ? ru
            ? ' с длинным заголовком для проверки переносов'
            : ' with a long title to check narrow layouts'
          : '');
      save(locale, {
        title,
        summary: title + (ru ? '. Проверка отображения карточки.' : '. Testing the project card.'),
        role: n === 1 ? (ru ? 'Тестовая роль' : 'Test role') : undefined,
        coverAlt: cover ? (ru ? 'Тестовая обложка ' : 'Test cover ') + n : undefined,
        screenshotAlts: gallery
          ? ru
            ? ['Тёмный образец', 'Светлый образец']
            : ['Dark sample', 'Light sample']
          : undefined,
      });
      const mdx = n === 1 ? 'technical-' + locale : 'content-fixture/' + locale;
      copyFileSync('tests/fixtures/' + mdx + '.mdx', join(dir, locale + '.mdx'));
    }
  }
}

try {
  copyInputs();
  await makeCatalog();
  if (mode === 'legal') {
    // Exercise the released state with synthetic text only in the disposable build.
    const copy = {
      draft: 'Unexpected draft marker',
      updated: 'Test date',
      privacy: [['Test', 'Sample']],
      request: 'Test contact',
      email: 'test@example.org',
      usage: 'Test use',
      intro: 'Storage fixture',
      columns: ['Use', 'Expiry'],
      rows: ['Language', 'Theme', 'Motion'].map((name) => [name, 'Example']),
      controls: 'Controls fixture',
      contact: 'Contact fixture',
    };
    const fixture = JSON.stringify({ en: copy, ru: copy });
    writeFileSync(
      join(root, 'src/content/policies.ts'),
      'export const policies = ' + fixture + ' as const;',
    );
    writeFileSync(
      join(root, 'src/content/notice-release.json'),
      JSON.stringify({
        status: 'published',
        sha256: createHash('sha256').update(fixture).digest('hex'),
      }),
    );
  } else {
    // Preserve draft isolation coverage after the live pair has been approved.
    writeFileSync(
      join(root, 'src/content/notice-release.json'),
      JSON.stringify({ status: 'draft' }),
    );
  }
  const run = (...args: string[]) =>
    execFileSync(process.execPath, [pnpm, ...args], {
      cwd: root,
      stdio: 'inherit',
      env: {
        ...process.env,
        VERCEL_ENV: mode === 'preview' ? 'preview' : 'production',
        NEXT_PUBLIC_SITE_URL: origin,
        // The same switch must not expose drafts on a production build.
        LOCAL_NOTICE_REVIEW: mode === 'legal' ? '' : '1',
        TEST_DEV: '0',
      },
    });
  run('install', '--offline', '--frozen-lockfile');
  run('build');
  execFileSync(process.execPath, ['scripts/shiki-audit.mjs', root, '--check', '--populated'], {
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  const suites = process.argv.includes('--full')
    ? []
    : [
        'security.spec.ts',
        ...(mode === 'preview' ? ['navigation.spec.ts'] : []),
        'showcase.spec.ts',
        'reader.spec.ts',
        'privacy.spec.ts',
        'discovery.spec.ts',
        'localization.spec.ts',
        'work.spec.ts',
        'home.spec.ts',
      ];
  run('test:e2e', ...suites);
} finally {
  assert.equal(dirname(root), parent);
  rmSync(root, { recursive: true, maxRetries: 3 });
}
