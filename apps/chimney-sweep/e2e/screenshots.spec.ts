/**
 * Capture 6 high-signal PNGs in docs/redesign/.
 * Run: SCREENSHOTS=1 npx playwright test e2e/screenshots.spec.ts
 */
import { test } from '@playwright/test';

import { openApp } from '@x10/shared/e2e';

const OWNER = 'Nora Lind';

test.describe('screenshots', () => {
  test.skip(!process.env.SCREENSHOTS, 'Set SCREENSHOTS=1 to capture screenshots.');

  test('desktop light + lens + tool', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop', 'desktop only');
    await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
    await openApp(page, '/', OWNER);
    await page.getByTestId('demo-banner').getByRole('button').first().click().catch(() => undefined);
    await page.waitForTimeout(500);
    await page.screenshot({ path: 'docs/redesign/desktop-light-stage.png' });

    await page.getByRole('radiogroup', { name: 'Lens' }).getByRole('radio', { name: /Projection/ }).click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: 'docs/redesign/desktop-lens.png' });

    await page.goto('/#/draught-gauge');
    await page.getByRole('heading', { name: 'Draught gauge' }).waitFor();
    await page.waitForTimeout(500);
    await page.screenshot({ path: 'docs/redesign/desktop-tool.png', fullPage: true });
  });

  test('desktop dark', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop', 'desktop only');
    await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
    await openApp(page, '/', OWNER);
    await page.getByTestId('demo-banner').getByRole('button').first().click().catch(() => undefined);
    await page.waitForTimeout(500);
    await page.screenshot({ path: 'docs/redesign/desktop-dark-stage.png' });
  });

  test('phone light', async ({ page }, info) => {
    test.skip(info.project.name !== 'phone', 'phone only');
    await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
    await openApp(page, '/', OWNER);
    await page.getByTestId('demo-banner').getByRole('button').first().click().catch(() => undefined);
    await page.waitForTimeout(500);
    await page.screenshot({ path: 'docs/redesign/phone-light-stage.png' });
  });

  test('phone dark', async ({ page }, info) => {
    test.skip(info.project.name !== 'phone', 'phone only');
    await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
    await openApp(page, '/', OWNER);
    await page.getByTestId('demo-banner').getByRole('button').first().click().catch(() => undefined);
    await page.waitForTimeout(500);
    await page.screenshot({ path: 'docs/redesign/phone-dark-stage.png' });
  });
});
