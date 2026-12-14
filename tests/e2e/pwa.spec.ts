import { expect, test } from '@playwright/test';

/** The installable app (D-021): the service worker's offline page and the home's install control. */

const OFFLINE_TITLE = 'אין חיבור לאינטרנט';
const INSTALL = 'התקנה';

test('the installed app shares the full suppliers directory from a searched URL', async ({ page }) => {
  const copies: string[] = [];
  const shares: ShareData[] = [];
  await page.exposeFunction('recordDirectoryCopy', (url: string) => { copies.push(url); });
  await page.exposeFunction('recordDirectoryShare', (data: ShareData) => { shares.push(data); });
  await page.addInitScript(() => {
    const matchMedia = window.matchMedia.bind(window);
    window.matchMedia = (query) => {
      const media = matchMedia(query);
      if (query === '(display-mode: standalone)') Object.defineProperty(media, 'matches', { value: true });
      return media;
    };
    Object.defineProperty(navigator, 'share', { value: Reflect.get(window, 'recordDirectoryShare') });
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: Reflect.get(window, 'recordDirectoryCopy') } });
  });

  await page.goto('/suppliers?q=בדיקה');
  await page.getByRole('banner').getByRole('button', { name: 'שיתוף' }).click();
  const sheet = page.getByRole('dialog', { name: 'שיתוף רשימת הספקים' });
  const directory = new URL('/suppliers', page.url()).href;
  await expect(sheet.getByRole('link', { name: 'שליחה בוואטסאפ' })).toHaveAttribute(
    'href', `https://wa.me/?text=${encodeURIComponent(directory)}`,
  );
  await sheet.getByRole('button', { name: 'העתקת הקישור' }).click();
  await expect(sheet.getByRole('status')).toHaveText('הקישור הועתק');
  expect(copies).toEqual([directory]);
  await sheet.getByRole('button', { name: 'אפשרויות נוספות' }).click();
  await expect.poll(() => shares).toEqual([{ url: directory }]);

  await page.goto(directory);
  await expect(page.getByRole('heading', { name: 'ספקים', level: 1 })).toBeVisible();
  await expect(page.getByRole('searchbox')).toHaveValue('');
});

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
