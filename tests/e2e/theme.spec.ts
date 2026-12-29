import { expect, test } from '@playwright/test';

test('system follows OS changes until an explicit choice, including after reload', async ({
  page,
}) => {
  const root = page.locator('html');
  const system = page.getByRole('radio', { name: 'System' });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  await expect(system).toBeChecked();
  await expect(root).toHaveAttribute('data-theme', 'dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(root).toHaveAttribute('data-theme', 'light');
  await page.getByRole('radio', { name: 'Light' }).check();
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.reload();
  await expect(page.getByRole('radio', { name: 'Light' })).toBeChecked();
  await expect(root).toHaveAttribute('data-theme', 'light');
  await system.check();
  await expect(root).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(system).toBeChecked();
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(root).toHaveAttribute('data-theme', 'light');
});

test('keeps dark mode across navigation, language changes and reloads', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  await page.getByRole('radio', { name: 'Dark' }).check();
  await page.getByRole('link', { name: 'View projects' }).click();
  await expect(page).toHaveURL('/work');
  await expect(page.getByRole('radio', { name: 'Dark' })).toBeChecked();
  await page.getByRole('link', { name: 'Русский' }).click();
  await expect(page).toHaveURL('/ru/work');
  await expect(page.getByRole('radio', { name: 'Тёмная' })).toBeChecked();
  await page.reload();
  await expect(page.getByRole('radio', { name: 'Тёмная' })).toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

for (const mode of ['light', 'dark'] as const) {
  test(`applies stored ${mode} before hydration and keeps it after React starts`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error' || /hydration|did not match/i.test(m.text())) errors.push(m.text());
    });
    await page.emulateMedia({ colorScheme: mode === 'light' ? 'dark' : 'light' });
    await page.addInitScript((value) => localStorage.setItem('portfolio-theme', value), mode);
    // Keep the inline bootstrap, but hold the application's JS until the first paint.
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(/\/_next\/static\/.*\.js(?:\?|$)/, async (route) => {
      await gate;
      await route.continue();
    });
    const radio = page.getByRole('radio', { name: mode, exact: false });
    const background = mode === 'light' ? 'rgb(245, 244, 240)' : 'rgb(17, 18, 20)';
    try {
      await page.goto('/', { waitUntil: 'commit' });
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await page.evaluate(
        () =>
          new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          ),
      );
      await expect(radio).toBeDisabled();
      await expect(page.locator('body')).toHaveCSS('background-color', background);
      await expect(page.locator('html')).toHaveAttribute('data-theme', mode);
    } finally {
      release();
    }
    await expect(radio).toBeEnabled();
    await expect(radio).toBeChecked();
    await expect(page.locator('body')).toHaveCSS('background-color', background);
    expect(errors).toEqual([]);
  });
}
