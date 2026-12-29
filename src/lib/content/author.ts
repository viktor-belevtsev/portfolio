import { createInterface } from 'node:readline';
import {
  readFile,
  copyFile,
  lstat,
  mkdir,
  mkdtemp,
  realpath,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import sharp from 'sharp';
import { loadContent, readProject } from './load.ts';
import {
  metadataSchema,
  projectsSchema,
  slugSchema,
  translationSchema,
  linkSchema,
  projectImage,
} from './schema.ts';

type Prompt = (label: string) => Promise<string>;
export async function createDraft(root: string, ask: Prompt, signal?: AbortSignal) {
  const { projects } = await loadContent(root);
  async function field(
    label: string,
    fallback = '',
    required = false,
    valid = (value: string) => !!value,
  ): Promise<string> {
    for (;;) {
      const value =
        (
          await ask(
            label +
              (fallback ? ' [' + fallback + ']' : required ? '' : ' (Enter — пропустить)') +
              ': ',
          )
        ).trim() || fallback;
      signal?.throwIfAborted();
      if ((!required && !value) || (valid(value) && !/[\p{Cc}]/u.test(value))) return value;
      console.log('Проверьте значение. ' + label);
    }
  }
  const name = await field('Название проекта', '', true);
  const suggested = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const slug = await field(
    'Адрес, латиница, цифры и дефис',
    slugSchema.safeParse(suggested).success ? suggested : '',
    true,
    (s) => slugSchema.safeParse(s).success,
  );
  const id = await field(
    'Постоянный ID',
    slug,
    true,
    (s) => metadataSchema.shape.id.safeParse(s).success,
  );
  if (projects.some((p) => p.id === id || p.slug === slug))
    throw Error('Адрес или ID уже занят. Выберите другой.');
  const translations = {
    en: {
      title: await field('Заголовок EN', name, true),
      summary: await field('Краткое описание EN', '', true),
    },
    ru: {
      title: await field('Заголовок RU', name, true),
      summary: await field('Краткое описание RU', '', true),
    },
  };
  const stack = (await field('Технологии через запятую'))
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  for (const [key, label] of [
    ['category', 'Категория'],
    ['role', 'Ваша роль'],
  ] as const) {
    const en = await field(label + ' EN');
    if (en) {
      Object.assign(translations.en, { [key]: en });
      Object.assign(translations.ru, { [key]: await field(label + ' RU', '', true) });
    }
  }
  const period = (await field('Год или период разработки')) || undefined;
  const links = [];
  for (const kind of ['demo', 'repo'] as const) {
    const url = await field(
      (kind === 'repo' ? 'Публичный репозиторий' : 'Сайт проекта') + ' — HTTPS без пароля',
      '',
      false,
      (s) => linkSchema.safeParse(s).success,
    );
    if (url) links.push({ kind, url });
  }
  const media = new Map<string, string>();
  async function image(label: string) {
    const file = await field(
      label + ' из .tools/project-inbox (имя файла)',
      '',
      false,
      (s) => projectImage.shape.src.safeParse('media/' + s).success && !media.has(s.toLowerCase()),
    );
    if (!file) return;
    const source = join(root, '.tools/project-inbox', file);
    if (!(await lstat(source)).isFile() || (await realpath(source)) !== resolve(source))
      throw Error('Используйте обычный файл в .tools/project-inbox.');
    const { width, height } = await sharp(await readFile(source)).metadata();
    media.set(file.toLowerCase(), source);
    return { src: 'media/' + file, width, height };
  }
  const cover = await image('Обложка');
  if (cover) {
    for (const lang of ['en', 'ru'] as const)
      Object.assign(translations[lang], {
        coverAlt: await field('Описание обложки ' + lang, '', true),
      });
  }
  const screenshots = [];
  const alts = { en: [] as string[], ru: [] as string[] };
  for (;;) {
    const shot = await image('Снимок ' + (screenshots.length + 1));
    if (!shot) break;
    screenshots.push(shot);
    for (const lang of ['en', 'ru'] as const)
      alts[lang].push(await field('Описание снимка ' + lang, '', true));
  }
  if (screenshots.length) {
    for (const lang of ['en', 'ru'] as const)
      Object.assign(translations[lang], { screenshotAlts: alts[lang] });
  }
  const featured =
    (
      await field('Выделить после публикации? да/нет', 'нет', true, (s) => /^(да|нет)$/i.test(s))
    ).toLowerCase() === 'да';
  const order = Number(
    await field(
      'Порядок, целое число',
      '100',
      true,
      (s) => /^-?\d+$/.test(s) && Number.isSafeInteger(Number(s)),
    ),
  );
  const meta = metadataSchema.parse({
    id,
    stack,
    period,
    links,
    featured,
    order,
    cover,
    screenshots: screenshots.length ? screenshots : undefined,
    status: 'draft',
  });
  if (
    (
      await ask(
        'Создать только черновик ' + slug + ' (ID ' + id + ')? Введите «да» для подтверждения: ',
      )
    )
      .trim()
      .toLowerCase() !== 'да'
  )
    return false;
  signal?.throwIfAborted();
  const base = join(root, 'src/content/projects');
  if ((await realpath(base)) !== resolve(base)) throw Error('Недопустимый путь каталога.');
  const tools = join(root, '.tools');
  await mkdir(tools, { recursive: true });
  if ((await realpath(tools)) !== resolve(tools)) throw Error('Недопустимый путь .tools.');
  const lock = join(tools, 'project-new.lock');
  await mkdir(lock);
  try {
    const temp = await mkdtemp(join(tools, 'draft-'));
    try {
      const save = (file: string, obj: unknown) =>
        writeFile(join(temp, file + '.json'), JSON.stringify(obj, null, 2) + '\n', { flag: 'wx' });
      await mkdir(join(temp, 'media'));
      for (const source of media.values())
        await copyFile(source, join(temp, 'media', basename(source)));
      await writeFile(join(temp, 'media', '.gitkeep'), '');
      await save('project', meta);
      for (const lang of ['en', 'ru'] as const) {
        await save(lang, translationSchema.parse(translations[lang]));
        await copyFile(
          new URL('../../../templates/project/' + lang + '.mdx', import.meta.url),
          join(temp, lang + '.mdx'),
        );
      }
      const current = await loadContent(root);
      const project = await readProject(root, slug, temp);
      projectsSchema.parse([...current.projects, project]);
      const dest = join(base, slug);
      if (
        await lstat(dest).catch((e) => {
          if (e.code !== 'ENOENT') throw e;
        })
      )
        throw Error('Папка уже существует.');
      signal?.throwIfAborted();
      await rename(temp, dest);
      return slug;
    } finally {
      await rm(temp, { recursive: true, force: true, maxRetries: 3 });
    }
  } finally {
    await rm(lock, { recursive: true });
  }
}

if (import.meta.main) {
  const root = process.cwd();
  if (process.argv[2] === 'list') {
    const { projects } = await loadContent(root);
    console.table(
      projects.map(({ slug, id, status, order, featured }) => ({
        slug,
        id,
        status,
        order,
        featured,
      })),
    );
  } else {
    console.log(
      'Новый проект · только черновик. Ctrl+C для отмены. Инструкция — docs/AUTHORING.ru.md',
    );
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const lines = rl[Symbol.asyncIterator]();
    const abort = new AbortController();
    const cancel = () => {
      abort.abort();
      rl.close();
    };
    rl.on('SIGINT', cancel);
    process.on('SIGINT', cancel);
    try {
      const slug = await createDraft(
        root,
        async (label) => {
          process.stdout.write(label);
          const line = await lines.next();
          if (line.done) throw Error('Ввод завершён. Операция отменена.');
          return line.value;
        },
        abort.signal,
      );
      console.log(
        slug
          ? 'Готово: src/content/projects/' +
              slug +
              ' · Заполните оба MDX по шаблону и удалите лишние разделы. Затем pnpm project:preview ' +
              slug
          : 'Отменено.',
      );
    } catch (e) {
      console.error(
        abort.signal.aborted
          ? 'Отменено.'
          : 'Не удалось создать проект. Проверьте ввод и файлы. ' + (e as Error).message,
      );
      process.exitCode = 1;
    } finally {
      process.off('SIGINT', cancel);
      rl.close();
    }
  }
}
