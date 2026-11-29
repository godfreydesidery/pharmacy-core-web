import { expect, test } from '@playwright/test';
import { seed } from './seed';
import { signIn } from './session';

/** Form rules that depend on live data, on the suite's own seeded pharmacy (e2e/seed.ts). */

test('a product in stock has its tracking mode locked', async ({ page }) => {
  await signIn(page, seed().admin);

  await page.goto('/catalogue/products');
  await page.locator('tr.clickable', { hasText: seed().product }).first().click();
  await page.waitForURL(/catalogue\/products\/[0-9a-f-]{36}/);
  const tracking = page.locator('.tracking');
  await expect(tracking).toHaveClass(/locked/);
  await expect(tracking.locator('input[type=radio]').first()).toBeDisabled();
  await expect(page.getByText(/Locked: \d+ units are held in stock/)).toBeVisible();
});
