import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
  lstatSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { loadContent } from './load.ts';
import { slugSchema } from './schema.ts';

export async function preparePreview(root: string, slug: string) {
  slugSchema.parse(slug);
  const source = await loadContent(root);
  const entry = source.projects.find((item) => item.slug === slug);
  if (!entry) throw Error('Проект не найден. Проверьте pnpm project:list.');
  const parent = join(root, '.tools');
  mkdirSync(parent, { recursive: true });
  const dir = mkdtempSync(join(parent, 'local-preview-'));
  try {
    const files = execFileSync(
      'git',
      [
        'ls-files',
        '--cached',
        '--others',
        '--exclude-standard',
        '-z',
        '--',
        'src',
        'public',
        'THIRD_PARTY_NOTICES.md',
        'package.json',
        'pnpm-lock.yaml',
        'next.config.ts',
        'tsconfig.json',
        'postcss.config.mjs',
        'pnpm-workspace.yaml',
      ],
      { cwd: root, encoding: 'utf8' },
    );
    for (const file of files.split('\0')) {
      if (!file || /(^|\/)\.env/.test(file)) continue;
      const from = join(root, file),
        to = join(dir, file);
      if (!lstatSync(from).isFile()) throw Error('Ожидался файл: ' + file);
      mkdirSync(dirname(to), { recursive: true });
      copyFileSync(from, to);
    }
    const path = join(dir, 'src/content/projects', entry.slug, 'project.json');
    const data = JSON.parse(readFileSync(path, 'utf8'));
    writeFileSync(path, JSON.stringify({ ...data, status: 'published' }));
    await loadContent(dir);
    return dir;
  } catch (error) {
    rmSync(dir, { recursive: true, force: true });
    throw error;
  }
}

if (import.meta.main) {
  const slug = process.argv[2],
    pnpm = process.env.npm_execpath;
  if (!pnpm || !slugSchema.safeParse(slug).success)
    throw Error('Пример: pnpm project:preview portfolio-2026');
  const dir = await preparePreview(resolve('.'), slug);
  const run = (...args: string[]) =>
    execFileSync(process.execPath, [pnpm, ...args], {
      cwd: dir,
      stdio: 'inherit',
      env: {
        ...process.env,
        VERCEL_ENV: 'preview',
        LOCAL_NOTICE_REVIEW: '1',
        NEXT_PUBLIC_SITE_URL: 'http://127.0.0.1:3213',
        NEXT_TELEMETRY_DISABLED: '1',
      },
    });
  try {
    run('install', '--offline', '--frozen-lockfile');
    run('build');
    console.log('Локальный просмотр http://127.0.0.1:3213/work/' + slug + ' · выход Ctrl+C');
    run('start', '-H', '127.0.0.1', '-p', '3213');
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
}
