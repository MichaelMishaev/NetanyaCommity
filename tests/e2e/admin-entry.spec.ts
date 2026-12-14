import { expect, test } from '@playwright/test';
import { expectNoHorizontalOverflow } from './helpers';

test('the home page has a way to the admin sign-in in its top bar menu', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('banner').getByRole('button', { name: 'עוד באתר' }).click();
  const entry = page.getByRole('menuitem', { name: /כניסת מנהל/ });
  await expect(entry).toHaveAttribute('href', '/admin');
  // The menu scales in before the item reaches its full touch-target height.
  await expect.poll(async () => (await entry.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
  await expectNoHorizontalOverflow(page);
  await entry.click();
  await expect(page).toHaveURL(/\/admin\/login$/);
});
