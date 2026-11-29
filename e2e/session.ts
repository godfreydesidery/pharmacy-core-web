import { Page } from '@playwright/test';
import { seed } from './seed';

/**
 * Signs in and, when asked to choose, picks the seeded pharmacy by its name and then its head
 * office (QA-TEST-1): a sign-in that belongs to several pharmacies no longer picks the wrong one.
 */
export async function signIn(page: Page, user: { email: string; password: string }): Promise<void> {
  await page.goto('/sign-in');
  await page.locator('#email').fill(user.email);
  await page.locator('#password').fill(user.password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  const entered = () =>
    page.waitForURL(/dashboard|pos|platform/, { timeout: 4_000 }).then(
      () => true,
      () => false,
    );
  if (await entered()) return;
  const picker = page.locator('.option');
  const pharmacy = picker.filter({ hasText: seed().tenantName });
  if (await pharmacy.isVisible().catch(() => false)) await pharmacy.click();
  if (await entered()) return;
  await picker.filter({ hasText: /head office/i }).click();
  await page.waitForURL(/dashboard|pos/);
}
