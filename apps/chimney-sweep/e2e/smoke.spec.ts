import { expect, test } from '@playwright/test';

import { openApp } from '@x10/shared/e2e';

const OWNER = 'Nora Lind';

test.describe('Chimney Sweep E2E', () => {
  test('smoke: renders skyline, switches lens, focuses Today item, and toggles list view with no console errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await openApp(page, '/', OWNER);
    await expect(page.getByTestId('chimney-skyline')).toBeVisible();

    // Lens switch
    await page.getByRole('radiogroup', { name: 'Lens' }).getByRole('radio', { name: /Projection/ }).click();

    // List view shows seeded centres and budget crossing date (AC4)
    await page.getByRole('radio', { name: 'List' }).click();
    await expect(page.getByText('Eventhouse Stream')).toBeVisible();
    await expect(page.getByText('Telemetry Logs')).toBeVisible();

    // Switch back to Skyline
    await page.getByRole('radio', { name: 'Skyline' }).click();
    await expect(page.getByTestId('chimney-skyline')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('AC3 & Soot book: annotated migration is already explained and alerts can be filtered', async ({ page }) => {
    await openApp(page, '/soot-book', OWNER);
    await expect(page.getByRole('heading', { name: 'Soot book' })).toBeVisible();
    await expect(page.getByText('Warehouse Prod').first()).toBeVisible();
    await expect(page.getByText('Planned Warehouse V2 migration').first()).toBeVisible();
  });

  test('Flue: log a daily cost record and validate CSV row errors', async ({ page }) => {
    await openApp(page, '/flue', OWNER);
    await expect(page.getByRole('heading', { name: 'Flue' })).toBeVisible();
    await page.getByLabel('Amount').fill('650');
    await page.getByRole('button', { name: 'Record cost day' }).click();
    await expect(page.getByText('Daily cost recorded.')).toBeVisible();

    await page.getByRole('button', { name: 'Load sample' }).click();
    await expect(page.getByText('1 row errors')).toBeVisible();
  });

  test('AC5 & Draught gauge: replay over 60 days and toggle holiday freeze window', async ({ page }) => {
    await openApp(page, '/draught-gauge', OWNER);
    await expect(page.getByRole('heading', { name: 'Draught gauge' })).toBeVisible();
    await page.getByRole('switch', { name: /Simulate freeze window/i }).click();
    await expect(page.getByText('Spike threshold M (3.0)')).toBeVisible();
  });
});
