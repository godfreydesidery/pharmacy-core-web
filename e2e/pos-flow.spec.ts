import { expect, test } from '@playwright/test';
import { seed } from './seed';
import { signIn } from './session';

/**
 * A cashier sells at the POS through the UI: picks the item in the select2-style picker, pays exact
 * cash, completes the sale (confirming it), sees the receipt, and finds the sale in the history.
 * Runs on the suite's own seeded pharmacy (e2e/seed.ts).
 */
test('cashier sells for exact cash and finds the sale in the history', async ({ page }) => {
  const { cashier, product } = seed();
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('response', (response) => {
    if (response.url().includes('/api/') && response.status() >= 500) {
      errors.push(`api ${response.status()} ${response.url()}`);
    }
  });

  await signIn(page, cashier);
  await page.goto('/pos');
  await page.locator('#till-picker').click();
  await page.locator('#till-search').fill('SEED Paracetamol');
  const option = page.locator('#till-options .opt', { hasText: product }).first();
  await expect(option).toBeVisible();
  await option.click();
  await page.locator('.entry-actions button.add').click();

  await page.locator('.chip', { hasText: /^\s*(exact|kamili)\s*$/i }).click();
  const complete = page.locator('button.complete').first();
  await expect(complete).toBeEnabled();
  await complete.click();
  // "Complete sale?" with its figures: confirmed in the app's own dialog.
  await page.locator('[role=alertdialog] button.ok').last().click();

  const pattern = /INV-HQ-[0-9]{6}/;
  const receipt = page.getByText(pattern).first();
  await expect(receipt).toBeVisible({ timeout: 15_000 });
  const number = (await receipt.innerText()).match(pattern)![0];

  await page.goto('/sales');
  await page.waitForLoadState('networkidle');
  await expect(page.getByText(number).first()).toBeVisible();
  expect(errors).toEqual([]);
});
