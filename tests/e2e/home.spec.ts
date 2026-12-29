import { expect, test, type Page } from '@playwright/test';
import { AxeBuilder } from '@axe-core/playwright';
import { projects, profile, published } from './catalog';

const widths = [320, 375, 768, 1024, 1440];
const selected = published
  .filter((item) => item.featured)
  .sort((a, b) => a.order - b.order || (a.slug < b.slug ? -1 : 1));

async function layout(page: Page) {
  const problems = await page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const errors: string[] = [];
    if (document.documentElement.scrollWidth > width) errors.push('page width');
    const tiles = Array.from(
      document.querySelectorAll<HTMLElement>('.mosaic .tile, .mosaic header, .identity'),
    );
    const cells = tiles.filter((el) =>
      el.matches('.identity')
        ? getComputedStyle(el).display !== 'contents'
        : !el.matches('.identity > .tile') ||
          getComputedStyle(el.parentElement!).display === 'contents',
    );
    for (const [index, el] of cells.entries()) {
      const box = el.getBoundingClientRect();
      if (
        box.left < 0 ||
        box.right > width + 1 ||
        box.width < 1 ||
        box.height < 1 ||
        el.scrollWidth > el.clientWidth + 1 ||
        el.scrollHeight > el.clientHeight + 1
      )
        errors.push(el.className);
      for (const prev of cells.slice(0, index)) {
        const other = prev.getBoundingClientRect();
        if (
          box.top < other.bottom - 1 &&
          box.bottom > other.top + 1 &&
          box.left < other.right - 1 &&
          box.right > other.left + 1
        )
          errors.push(el.className + ' overlaps ' + prev.className);
      }
    }
    for (const el of document.querySelectorAll<HTMLElement>(
      '.mosaic a,.mosaic button,.mosaic input',
    )) {
      const box = el.getBoundingClientRect();
      if (box.width && (box.width < 44 || box.height < 44)) errors.push(el.className + ' target');
    }
    return errors;
  });
  expect(problems).toEqual([]);
}

for (const locale of ['en', 'ru'] as const) {
  const ru = locale === 'ru';
  const prefix = ru ? '/ru' : '';
  const name =
    typeof profile?.displayName === 'string' ? profile.displayName : profile?.displayName[locale];
  const home = prefix || '/';
  test(
    locale + ' localized homepage mirrors the published catalog and profile',
    async ({ page }) => {
      await page.goto(home);
      await expect(page.locator('main h1')).toHaveText(
        ru ? 'Привет, я Виктор.' : "Hi, I'm Viktor.",
      );
      await expect(page.locator('.identity-mark')).toHaveText(
        profile?.story?.[locale].role ?? name ?? '2026',
      );
      await expect(page.locator('main .preview-art,main dialog,main pre')).toHaveCount(0);
      await expect(page.locator('.stack h2')).toHaveText(
        profile?.skills.length ? (ru ? 'Навыки' : 'Skills') : ru ? 'Стек сайта' : 'Site stack',
      );
      for (const group of profile?.skills ?? [])
        for (const value of group.technologies)
          await expect(page.locator('.stack')).toContainText(value);
      await expect(page.locator('footer ul a[href^="https"]')).toHaveCount(
        profile?.links.length ?? 0,
      );
      for (const [index, link] of (profile?.links ?? []).entries()) {
        await expect(page.locator('footer ul a[href^="https"]').nth(index)).toHaveAttribute(
          'href',
          link.url,
        );
        await expect(page.locator('footer ul a[href^="https"]').nth(index)).toHaveAccessibleName(
          link.kind,
        );
      }
      if (!profile?.links.length && !profile?.email)
        await expect(page.locator('footer')).toContainText(
          ru ? 'Публичных ссылок пока нет' : 'No public links yet',
        );
      await expect(page.locator('.showcase')).toHaveCount(Number(selected.length > 0));
      await expect(page.locator('.reel')).toHaveCount(Number(selected.length > 1));
      await expect(page.locator('.other,.overview')).toHaveCount(0);
      if (selected.length)
        await expect(page.locator('.first')).toContainText(selected[0][locale].summary);
      if (profile?.story)
        await expect(page.locator('.bio')).toContainText(profile.story[locale].next);
      for (const item of projects.filter((item) => item.status === 'draft'))
        await expect(page.locator('a[href="' + prefix + '/work/' + item.slug + '"]')).toHaveCount(
          0,
        );
      if (!selected.length) {
        await expect(page.locator('.empty-work')).toContainText(
          published.length
            ? ru
              ? 'Смотреть работы'
              : 'View projects'
            : ru
              ? 'Работ пока нет'
              : 'No projects yet',
        );
        await page.locator('.empty-work').click();
        await expect(page).toHaveURL(prefix + '/work');
      }
      for (const [i, item] of selected.entries()) {
        await page.goto(home);
        if (selected.length > 1) {
          await page.emulateMedia({ reducedMotion: 'reduce' });
          for (let j = 0; j < i; j++) await page.locator('.reel-buttons button').last().click();
        }
        const card = page.locator('a.showcase, .reel-link');
        await expect(card.locator('h2')).toHaveText(item[locale].title);
        if (item.cover)
          await expect(card.locator('img')).toHaveAttribute('alt', item[locale].coverAlt!);
        await card.click();
        await expect(page).toHaveURL(prefix + '/work/' + item.slug);
        await expect(page.locator('h1')).toHaveText(item[locale].title);
      }
    },
  );

  test(
    locale + ' grid tracks, images and enlarged text reflow without overlaps',
    async ({ page }) => {
      await page.goto(home);
      await page.evaluate(() => document.fonts.ready.then(() => true));
      const images = page.locator('main img');
      const fits = [
        ...(profile?.portrait ? ['cover'] : []),
        ...selected.slice(0, 1).flatMap((item) => (item.cover ? [item.cover.fit ?? 'cover'] : [])),
      ];
      await expect(images).toHaveCount(fits.length);
      if (profile?.portrait)
        await expect(page.locator('.portrait img')).toHaveAccessibleName(
          (ru ? 'Портрет — ' : 'Portrait of ') + name,
        );
      for (const scale of [100, 200]) {
        await page.evaluate((value) => {
          document.documentElement.style.fontSize = value + '%';
        }, scale);
        for (const width of widths) {
          await page.setViewportSize({ width, height: 900 });
          await test.step(width + 'px at ' + scale + '%', async () => {
            await layout(page);
            const grid = page.locator('.mosaic');
            if (scale === 100) {
              await expect(grid).toHaveCSS('column-gap', width < 640 ? '10px' : '12px');
              expect((await grid.boundingBox())!.width).toBeLessThanOrEqual(1200);
              const a = (await page.locator('.identity-body').boundingBox())!;
              const frame = (await page.locator('.identity').boundingBox()) ?? a;
              const b = (await page.locator('.portrait').boundingBox())!;
              expect(frame.y).toBeCloseTo(b.y);
              expect(frame.width).toBeGreaterThan(b.width);
              if (width >= 1024)
                expect((await page.locator('header').boundingBox())!.x).toBeGreaterThan(
                  b.x + b.width,
                );
            } else if (width <= 375)
              expect((await page.locator('.portrait').boundingBox())!.y).toBeGreaterThan(
                (await page.locator('.identity').boundingBox())!.y,
              );
            if (process.env.CAPTURE_DESIGN === '1' && scale === 200 && width === 320)
              await page.screenshot({
                path: '.tools/review/layout/interaction/' + locale + '-text-200.png',
                fullPage: true,
              });
            for (const [imageIndex, img] of (await images.all()).entries()) {
              await img.scrollIntoViewIfNeeded();
              await expect
                .poll(() =>
                  img.evaluate(async (image) => {
                    try {
                      await (image as HTMLImageElement).decode();
                      return true;
                    } catch {
                      return false;
                    }
                  }),
                )
                .toBe(true);
              await expect(img).toHaveCSS('object-fit', fits[imageIndex]);
              const source = img.locator('xpath=preceding-sibling::source');
              await expect((await source.count()) ? source : img).toHaveAttribute('sizes', /vw/);
              expect(
                await img.evaluate(
                  (el) =>
                    el.clientWidth > 0 &&
                    el.clientHeight > 0 &&
                    (el as HTMLImageElement).naturalWidth > 0,
                ),
              ).toBe(true);
            }
          });
        }
      }
    },
  );

  test(
    locale + ' keyboard order, visible focus, no motion and localized actions',
    async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto(home);
      await expect(page.getByRole('radio', { name: ru ? 'Системная' : 'System' })).toBeChecked();
      await page.keyboard.press('Tab');
      const skip = page.locator('.ui-skip');
      await expect(skip).toBeFocused();
      for (const control of await page.locator('header a:visible,header input:checked').all()) {
        await page.keyboard.press('Tab');
        await expect(control).toBeFocused();
        await expect(control).toHaveAccessibleName(/\S/);
      }
      await skip.press('Enter');
      await expect(page.locator('main')).toBeFocused();
      for (const link of await page
        .locator('main a,main button:visible,footer a,footer button:visible')
        .all()) {
        await page.keyboard.press('Tab');
        await expect(link).toBeFocused();
        await expect(link).toHaveAccessibleName(/\S/);
        await expect(link).toHaveCSS('outline-style', 'solid');
        await expect(link).toHaveCSS('transition-duration', /^0s(, 0s)*$/);
        if (process.env.CAPTURE_DESIGN === '1' && (await link.evaluate((el) => el.matches('.bio'))))
          await page.screenshot({
            path: '.tools/review/layout/interaction/' + locale + '-focus.png',
            fullPage: true,
          });
      }
      await page.locator('.bio').press('Enter');
      await expect(page).toHaveURL(prefix + '/about');
    },
  );

  for (const mode of ['light', 'dark'] as const)
    test(locale + ' ' + mode + ' homepage accessibility and preference', async ({ page }) => {
      await page.goto(home);
      await page.locator('input[value="' + mode + '"]').check();
      await page.reload();
      await expect(page.locator('html')).toHaveAttribute('data-theme', mode);
      for (const width of [320, 768, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await layout(page);
        const { violations } = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
          .analyze();
        expect(violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([]);
      }
      await page.locator('.identity a').click();
      await expect(page).toHaveURL(prefix + '/work');
      await expect(page.locator('input[value="' + mode + '"]')).toBeChecked();
    });
}
