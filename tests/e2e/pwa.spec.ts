import { expect, test } from '@playwright/test';

/** The installable app (D-021): the service worker's offline page and the home's install control. */

const OFFLINE_TITLE = 'אין חיבור לאינטרנט';
const INSTALL = 'התקנה';

test('the service worker script is served fresh, as JavaScript, with the offline page inside', async ({ request }) => {
  const response = await request.get('/sw.js');
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toBe('text/javascript; charset=utf-8');
  expect(response.headers()['cache-control']).toBe('no-cache, no-store, must-revalidate');
  expect(await response.text()).toContain(OFFLINE_TITLE);
});

test.describe('without a connection', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'Service workers are checked in Chromium');

  test('a page shows the Hebrew offline page with the logo, and comes back with the connection', async ({
    page,
    context,
  }) => {
    await page.goto('/');
    // The worker claims the open page once it is active.
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);

    await context.setOffline(true);
    const response = await page.goto('/suppliers');

    expect(response?.status()).toBe(503);
    await expect(page).toHaveURL(/\/suppliers$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(OFFLINE_TITLE);
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    const logo = page.getByRole('img', { name: 'ועד ההורים העירוני נתניה' });
    await expect.poll(() => logo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);

    // "טעינה מחדש" tries the same address again; still offline, the offline page comes back.
    await page.getByRole('link', { name: 'טעינה מחדש' }).click();
    await expect(page).toHaveURL(/\/suppliers$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(OFFLINE_TITLE);

    // When the connection returns, the page reloads by itself.
    await context.setOffline(false);
    await expect(page.getByRole('heading', { level: 1 })).not.toHaveText(OFFLINE_TITLE);
    await expect(page).toHaveURL(/\/suppliers$/);
  });
});

test.describe('install control on an iPhone', () => {
  test.skip(({ browserName }) => browserName !== 'webkit', 'The steps are for iPhone and iPad');

  test('the home offers the steps in a sheet, which closes back to the control', async ({ page }) => {
    await page.goto('/');
    const control = page.getByRole('banner').getByRole('button', { name: INSTALL });
    await control.click();

    const sheet = page.getByRole('dialog', { name: 'התקנת האפליקציה' });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole('listitem')).toHaveCount(3);

    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
    await expect(control).toBeFocused();
  });

  test('sub-pages keep the top bar as it was', async ({ page }) => {
    await page.goto('/suppliers');
    await expect(page.getByRole('banner').getByRole('link').first()).toBeVisible();
    await expect(page.getByRole('banner').getByRole('button', { name: INSTALL })).toHaveCount(0);
  });
});
