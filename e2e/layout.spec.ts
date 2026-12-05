import { expect, test } from '@playwright/test';
import { seed } from './seed';
import { signIn } from './session';

/**
 * Layout rules that only a real browser can measure, on the suite's own pharmacy (e2e/seed.ts):
 * WCAG 2.2 reflow at 320 px (QA-A11Y-1), target size 24 px (QA-A11Y-2) and money never cut off on
 * a phone (QA-UI-1).
 */

test('320 px: no page scrolls sideways (WCAG 1.4.10)', async ({ page }) => {
  await signIn(page, seed().admin);
  await page.setViewportSize({ width: 320, height: 720 });
  const wide: string[] = [];
  for (const path of [
    '/dashboard',
    '/pos',
    '/inventory/stock',
    '/catalogue/products',
    '/reports',
    // QA-UI-2: the vouchers table and the account cards made a phone scroll sideways.
    '/sales/vouchers',
    '/account',
  ]) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    if (width > 320) wide.push(`${path} ${width}px`);
  }
  expect(wide).toEqual([]);
});

test('the currency chip remove button is at least 24 x 24 px (WCAG 2.5.8)', async ({ page }) => {
  await signIn(page, seed().admin);
  await page.goto('/admin/settings');
  await page.waitForLoadState('networkidle');
  const remove = page.locator('.chip-x').first();
  await expect(remove).toBeVisible();
  const box = (await remove.boundingBox())!;
  expect(box.width).toBeGreaterThanOrEqual(24);
  expect(box.height).toBeGreaterThanOrEqual(24);
});

test('a phone shows the report key figures whole (no "TZS 40...")', async ({ page }) => {
  await signIn(page, seed().admin);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/reports');
  await page.waitForLoadState('networkidle');
  await expect(page.locator('.stat .value').first()).toBeVisible();
  const cut = await page.$$eval('.stat .value', (values) =>
    values.filter((v) => v.scrollWidth > v.clientWidth + 1).map((v) => v.textContent?.trim()),
  );
  expect(cut).toEqual([]);
});
