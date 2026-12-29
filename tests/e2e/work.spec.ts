import { test, expect, type Page } from '@playwright/test';
import { AxeBuilder } from '@axe-core/playwright';
import { published, projects } from './catalog';
import { readFileSync } from 'node:fs';

const ordered = [...published].sort((a, b) => a.order - b.order || (a.slug < b.slug ? -1 : 1));
const sizes = [
  [320, 700],
  [375, 812],
  [768, 1024],
  [1024, 768],
  [1440, 900],
];
const capture = process.env.CAPTURE_WORK === '1';

function isTechnicalFixture(slug: string, locale: string) {
  return (
    readFileSync('src/content/projects/' + slug + '/' + locale + '.mdx', 'utf8') ===
    readFileSync('tests/fixtures/technical-' + locale + '.mdx', 'utf8')
  );
}

async function checkPage(page: Page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    for (const image of document.images) image.loading = 'eager';
    // Let the browser select a new srcset candidate after a viewport change.
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
  });
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const images = Array.from(document.images);
          const result = await Promise.all(
            images.map(async (img) => {
              const source = img.currentSrc;
              if (!img.complete || !img.naturalWidth) return img.src;
              try {
                await img.decode();
              } catch {
                return img.src;
              }
              return source === img.currentSrc && img.naturalWidth > 0 ? null : img.src;
            }),
          );
          return result.filter(Boolean);
        }),
      { timeout: 10000 },
    )
    .toEqual([]);
  const overflow = await page.evaluate(() => {
    const problems: string[] = [];
    if (document.documentElement.scrollWidth > innerWidth) problems.push('document');
    for (const el of document.querySelectorAll(
      'main,main pre,.work-entry,.case-intro,.case-prose,.case-neighbors a',
    )) {
      if (el.scrollWidth > el.clientWidth + 1) problems.push(el.className || el.tagName);
    }
    for (const img of document.images)
      if (
        !img.alt ||
        !img.naturalWidth ||
        !img.hasAttribute('height') ||
        !img.hasAttribute('width')
      )
        problems.push('image');
    return problems;
  });
  expect(overflow).toEqual([]);
}
async function checkNarrowTable(page: Page) {
  const region = page.locator('.case-table').first();
  await expect(region.getByRole('columnheader')).toHaveCount(3);
  const fragments = await region.locator('td, th').evaluateAll((cells) => {
    const range = document.createRange();
    const broken = [];
    for (const cell of cells) {
      const node = cell.firstChild!;
      for (const match of node.textContent!.matchAll(/\S+/gu)) {
        range.setStart(node, match.index);
        range.setEnd(node, match.index + match[0].length);
        if (range.getClientRects().length > 1) broken.push(match[0]);
      }
    }
    return broken;
  });
  expect(fragments).toEqual([]);
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '200%';
  });
  await checkPage(page);
  await region.focus();
  await expect(region).toBeFocused();
  expect(await region.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => region.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
  await region.evaluate((el) => {
    el.scrollLeft = el.scrollWidth;
  });
  expect(
    await region.evaluate(
      (el) =>
        el.querySelector('td:last-child')!.getBoundingClientRect().right <=
        el.getBoundingClientRect().right + 1,
    ),
  ).toBe(true);
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '';
  });
  await region.evaluate((el) => {
    el.scrollLeft = 0;
  });
}

async function axe(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([]);
}

for (const locale of ['en', 'ru'] as const) {
  const index = locale === 'en' ? '/work' : '/ru/work';
  const project = ordered.find((item) => item.cover && item.stack.length);
  if (project)
    for (const mobile of [false, true]) {
      test.describe(locale + (mobile ? ' touch' : ' mouse'), () => {
        test.use({
          hasTouch: mobile,
          viewport: mobile ? { width: 375, height: 812 } : { width: 1440, height: 900 },
          colorScheme: mobile === (locale === 'en') ? 'dark' : 'light',
          reducedMotion: 'no-preference',
        });
        test('the whole project card follows its single link', async ({ page }) => {
          const target = index + '/' + project.slug;
          const card = page
            .locator('.work-entry')
            .filter({ has: page.locator(`a[href="${target}"]`) });
          await page.goto(index);
          await expect(card.locator('a')).toHaveCount(1);
          for (const region of [
            '.work-thumbnail img',
            'h2 span',
            'h2 svg',
            '.work-caption p',
            '.work-tags span',
            '.work-caption',
          ]) {
            await test.step(region, async () => {
              const part = card.locator(region).first();
              await part.scrollIntoViewIfNeeded();
              const box = (await part.boundingBox())!;
              const padding = region === '.work-caption';
              const x = box.x + (padding ? 5 : box.width / 2);
              const y = box.y + box.height / 2;
              if (mobile) await page.touchscreen.tap(x, y);
              else await page.mouse.click(x, y);
              await expect(page).toHaveURL(target);
              await expect(page.locator('article h1')).toHaveText(project[locale].title);
              await page.goBack();
              await expect(page).toHaveURL(index);
            });
          }
        });
      });
    }
  test(
    locale + ' keyboard catalog, order, neighbors and localized technical content',
    async ({ page }) => {
      await page.goto(index);
      const links = page.locator('.work-entry h2 a');
      await expect(links).toHaveText(ordered.map((p) => p[locale].title));
      await expect(page.locator('.featured')).toHaveCount(ordered.filter((p) => p.featured).length);
      for (const draft of projects.filter((p) => p.status === 'draft'))
        await expect(page.locator('a[href="' + index + '/' + draft.slug + '"]')).toHaveCount(0);
      await page.locator('.ui-skip').press('Enter');
      await page.keyboard.press('Tab');
      if (!ordered.length) {
        await expect(page.locator('.work-empty a')).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(page).toHaveURL(locale === 'en' ? '/' : '/ru');
        return;
      }
      await expect(links.first()).toBeFocused();
      await expect(links.first()).toHaveCSS('outline-style', 'solid');
      await page.keyboard.press('Enter');
      for (const [i, item] of ordered.entries()) {
        await expect(page).toHaveURL(index + '/' + item.slug);
        await expect(page.getByRole('navigation').locator('[aria-current="location"]')).toHaveText([
          locale === 'en' ? 'Work' : 'Проекты',
        ]);
        const copy = item[locale];
        await expect(page.locator('article h1')).toHaveText(copy.title);
        await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
          'content',
          copy.title + (locale === 'en' ? ' — Viktor Belevtsev' : ' — Виктор Белёвцев'),
        );
        await expect(page.locator('.case-intro p')).toHaveText(copy.summary);
        await expect(page.locator('.case-cover')).toHaveCount(Number(!!item.cover));
        if (item.cover)
          await expect(page.locator('.case-cover')).toHaveAttribute('alt', copy.coverAlt!);
        const role = copy.role ?? item.role;
        if (role) await expect(page.locator('.case-facts')).toContainText(role);
        await expect(page.locator('.case-links a')).toHaveCount(item.links.length);
        for (const [j, l] of item.links.entries()) {
          const link = page.locator('.case-links a').nth(j);
          await expect(link).toHaveAttribute('href', l.url);
          await expect(link).toHaveAttribute('rel', 'noreferrer');
          if (l.kind === 'demo') await expect(link).toHaveAccessibleName(new URL(l.url).hostname);
        }
        await expect(page.locator('.case-gallery img')).toHaveCount(item.screenshots?.length ?? 0);
        for (const [j, alt] of (copy.screenshotAlts ?? []).entries())
          await expect(page.locator('.case-gallery img').nth(j)).toHaveAttribute('alt', alt);
        if (isTechnicalFixture(item.slug, locale)) {
          for (const selector of [
            'blockquote',
            'h2',
            'h3',
            'pre code',
            'li code',
            'ul',
            'ol',
            'kbd',
            'table th',
            'table td',
            'a[rel=noreferrer]',
          ])
            await expect(page.locator('.case-prose ' + selector).first()).toBeVisible();
          const table = page.locator('.case-table');
          await table.focus();
          await expect(table).toBeFocused();
          await expect(table).toHaveAccessibleName(
            locale === 'ru' ? 'Таблица данных' : 'Data table',
          );
          await expect(page.locator('.case-prose h2').first()).toHaveText(
            locale === 'ru' ? 'Обзор' : 'Overview',
          );
        }
        await checkPage(page);
        const neighbors = page.locator('.case-neighbors a');
        expect(
          await neighbors.evaluateAll((nodes) => nodes.map((el) => el.getAttribute('href'))),
        ).toEqual(
          [ordered[i - 1], ordered[i + 1]].filter(Boolean).map((p) => index + '/' + p.slug),
        );
        if (ordered[i + 1]) await neighbors.last().press('Enter');
      }
      if (ordered.length > 1) {
        await page.locator('.case-neighbors a').first().click();
        await expect(page).toHaveURL(index + '/' + ordered[ordered.length - 2].slug);
      }
      await page.locator('.case-back').press('Enter');
      await expect(page).toHaveURL(index);
    },
  );

  for (const mode of ['light', 'dark'] as const)
    test(locale + ' ' + mode + ' work, article, reflow and accessibility', async ({ page }) => {
      test.setTimeout(120000);
      await page.goto(index);
      await page.locator('input[value="' + mode + '"]').check();
      const paths = [index, ...ordered.slice(0, 3).map((p) => index + '/' + p.slug)];
      for (const [i, path] of paths.entries()) {
        await page.goto(path);
        await expect(page.locator('html')).toHaveAttribute('data-theme', mode);
        await page.mouse.move(0, 0);
        for (const [width, height] of sizes) {
          await page.setViewportSize({ width, height });
          await checkPage(page);
          if (i === 0) {
            for (const [index, item] of ordered.entries()) {
              if (item.cover)
                await expect(
                  page.locator('.work-entry').nth(index).locator('.work-thumbnail img'),
                ).toHaveCSS('object-fit', item.cover.fit ?? 'cover');
            }
          }
          if (i > 0 && width <= 375 && isTechnicalFixture(ordered[i - 1].slug, locale))
            await checkNarrowTable(page);
          if (capture && i <= 1)
            await page.screenshot({
              path:
                '.tools/review/work/' +
                (i ? 'article' : ordered.length ? 'catalog' : 'empty') +
                '/' +
                locale +
                '-' +
                mode +
                '-' +
                width +
                '.png',
              fullPage: true,
              animations: 'disabled',
            });
          if ((width === 320 || width === 1440) && i <= 1) await axe(page);
        }
        await page.setViewportSize({ width: 320, height: 700 });
        await page.evaluate(() => {
          document.documentElement.style.fontSize = '200%';
        });
        await checkPage(page);
      }
    });
}
