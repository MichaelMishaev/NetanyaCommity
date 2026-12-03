import { expect, test, type Page } from '@playwright/test';

/** The logo in the three places outside the page itself: the browser tab, an installed app, a shared link. */

async function attribute(page: Page, selector: string, name: string) {
  const value = await page.locator(selector).first().getAttribute(name);
  expect(value, selector).toBeTruthy();
  return value as string;
}

async function expectImage(page: Page, url: string) {
  // Link previews carry an absolute URL; fetch the same path from the server under test.
  const { pathname, search } = new URL(url, 'http://localhost');
  const response = await page.request.get(pathname + search);
  expect(response.status(), url).toBe(200);
  expect(response.headers()['content-type'], url).toMatch(/^image\//);
}

for (const path of ['/', '/suppliers']) {
  test.describe(`branding on ${path}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.goto(path);
    });

    test('the browser tab and the iPhone home screen have an icon', async ({ page }) => {
      await expectImage(page, await attribute(page, 'link[rel="icon"][href^="/favicon.ico"]', 'href'));
      await expectImage(page, await attribute(page, 'link[rel="icon"][href^="/icon.png"]', 'href'));
      await expectImage(page, await attribute(page, 'link[rel="apple-touch-icon"]', 'href'));
    });

    test('the manifest makes the site installable with the logo', async ({ page }) => {
      const response = await page.request.get(await attribute(page, 'link[rel="manifest"]', 'href'));
      expect(response.status()).toBe(200);
      const manifest = await response.json();
      expect(manifest).toMatchObject({ id: '/', start_url: '/', scope: '/', display: 'standalone', lang: 'he', dir: 'rtl' });
      expect(manifest.icons.map((icon: { sizes: string; purpose: string }) => `${icon.sizes} ${icon.purpose}`)).toEqual([
        '192x192 any',
        '512x512 any',
        '512x512 maskable',
      ]);
      for (const icon of manifest.icons) await expectImage(page, icon.src);
    });

    test('a shared link carries the logo', async ({ page }) => {
      const image = await attribute(page, 'meta[property="og:image"]', 'content');
      expect(image).toMatch(/^https?:\/\//);
      await expectImage(page, image);
      expect(await attribute(page, 'meta[property="og:image:width"]', 'content')).toBe('1200');
      expect(await attribute(page, 'meta[property="og:image:height"]', 'content')).toBe('630');
      expect(await attribute(page, 'meta[property="og:title"]', 'content')).toBe(await page.title());
      await attribute(page, 'meta[property="og:description"]', 'content');
      await attribute(page, 'meta[name="twitter:image"]', 'content');
    });
  });
}
