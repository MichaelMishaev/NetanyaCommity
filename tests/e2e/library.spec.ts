import { createHash } from 'node:crypto';
import { request as httpRequest } from 'node:http';
import { expect, test, type APIRequestContext, type Page, type TestInfo } from '@playwright/test';
import { expectNoHorizontalOverflow } from './helpers';
import { resetAndSeed } from './setup-db';

/** The synthetic password whose hash playwright.config.ts gives the server (as in admin.spec.ts). */
const PASSWORD = 'e2e-synthetic-password-1';
const ORIGIN = 'http://localhost:3100';
const UNKNOWN = '30000000-0000-4000-8000-000000000099';
const LOGIN_URL = /\/admin\/login$/;
const TITLE = 'SECRET-TITLE נוהל לבדיקה';
const FIRST = 'SECRET-BYTES-1';
const SECOND = 'SECRET-BYTES-2';
const pdf = (marker: string, name = 'נוהל לבדיקה.pdf') => ({
  name,
  mimeType: 'application/pdf',
  buffer: Buffer.from(`%PDF-1.7\n${marker}\n%%EOF\n`),
});

/** One server allows 5 sign-ins per address, so each test, project and retry has its own. */
function callerHeaders(testInfo: TestInfo): Record<string, string> {
  const seed = `${testInfo.project.name}:${testInfo.testId}:${testInfo.retry}:${testInfo.repeatEachIndex}`;
  const [a = 0, b = 0, c = 0] = createHash('sha256').update(seed).digest();
  return { 'X-Forwarded-For': `10.${a}.${b}.${c}` };
}

test.use({ serviceWorkers: 'block' });

test.beforeEach(async ({ context }, testInfo) => {
  await context.setExtraHTTPHeaders(callerHeaders(testInfo));
  await resetAndSeed();
});

test.afterAll(async () => {
  await resetAndSeed();
});

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const field = (page: Page, label: string) => page.getByLabel(label, { exact: true });
const radio = (page: Page, name: string) => page.getByRole('radio', { name, exact: true });
const heading = (page: Page) => page.getByRole('heading', { level: 1 });
const fileForm = (page: Page) => page.locator('main form').filter({ has: page.locator('input[type="file"]') });
const fileSubmit = (page: Page) => fileForm(page).locator('button:not([type="button"])');

async function signIn(page: Page): Promise<void> {
  await page.goto('/admin/login');
  await field(page, 'סיסמה').fill(PASSWORD);
  await button(page, 'כניסה').click();
  await expect(page).toHaveURL(/\/admin$/);
}

async function sessionCookie(page: Page): Promise<string> {
  const cookie = (await page.context().cookies()).find((entry) => entry.name === 'admin_session');
  expect(cookie).toBeDefined();
  return `admin_session=${cookie?.value}`;
}

async function fillNewItem(page: Page, file: ReturnType<typeof pdf>): Promise<void> {
  await page.goto('/admin/library/new');
  await field(page, 'כותרת').fill(TITLE);
  await field(page, 'תיאור').fill('תיאור לבדיקה');
  await field(page, 'קובץ').setInputFiles(file);
}

async function submitUpload(page: Page, submit = button(page, 'העלאה')): Promise<void> {
  await Promise.all([page.waitForResponse((response) => response.request().method() === 'POST'), submit.click()]);
  await page.waitForLoadState();
}

async function openItem(page: Page): Promise<string> {
  await page.goto('/admin/library');
  await page.getByRole('link', { name: TITLE }).click();
  await expect(page).toHaveURL(/\/admin\/library\/[0-9a-f-]{36}/);
  return new URL(page.url()).pathname;
}

const downloadHrefs = async (page: Page) =>
  page.locator('main a[href^="/files/"]').evaluateAll((links) => links.map((a) => a.getAttribute('href') as string));

async function expectNotPublic(visitor: APIRequestContext, hrefs: string[]): Promise<void> {
  for (const path of ['/', '/library', '/library?search=SECRET', '/library?q=SECRET']) {
    for (const headers of [{}, { RSC: '1' }] as Record<string, string>[]) {
      const body = await (await visitor.get(path, { headers })).text();
      expect(body, path).not.toContain('SECRET-TITLE');
      for (const href of hrefs) expect(body, path).not.toContain(href);
    }
  }
  for (const href of hrefs) expect((await visitor.get(href)).status(), href).toBe(404);
}

/** Posts to an upload address. Without `cookie` it is a stranger; `origin` is what the browser would send. */
async function post(visitor: APIRequestContext, url: string, origin: string, cookie?: string) {
  return visitor.post(url, {
    maxRedirects: 0,
    headers: { Origin: origin, ...(cookie ? { Cookie: cookie } : {}) },
    multipart: { title: TITLE, description: '', visibility: 'visible', visible: 'true', file: pdf(FIRST) },
  });
}

/** Only the headers are sent: an answer proves that the size was refused before the body was read. */
function postHeadersOnly(url: string, cookie: string): Promise<{ status: number; location: string }> {
  return new Promise((resolve, reject) => {
    const request = httpRequest(
      new URL(url, ORIGIN),
      {
        method: 'POST',
        headers: {
          Origin: ORIGIN,
          Cookie: cookie,
          'Content-Type': 'multipart/form-data; boundary=x',
          'Content-Length': String(40 * 1024 * 1024),
        },
      },
      (response) => {
        resolve({ status: response.statusCode ?? 0, location: String(response.headers.location ?? '') });
        request.destroy();
      },
    );
    request.setTimeout(10_000, () => request.destroy(new Error('no answer before the body')));
    request.on('error', reject);
    request.flushHeaders();
  });
}

test.describe('library without a session', () => {
  test('admin pages lead to the login, the public page is empty and no file is found', async ({ page }) => {
    for (const path of ['/admin/library', '/admin/library/new', `/admin/library/${UNKNOWN}`]) {
      await page.goto(path);
      await expect(page).toHaveURL(LOGIN_URL);
      await expect(page.locator('input[type="file"]')).toHaveCount(0);
    }
    await page.goto('/library');
    await expect(heading(page)).toHaveText('ספרייה');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('main a[href^="/files/"]')).toHaveCount(0);
    await expectNoHorizontalOverflow(page);
    await page.goto('/');
    await expect(page.locator('main a[href="/library"]')).toHaveCount(0);
    for (const id of [UNKNOWN, 'not-a-uuid']) expect((await page.request.get(`/files/${id}`)).status()).toBe(404);
  });
});

test.describe('the signed-in admin keeps the library', () => {
  test.skip(({ browserName }) => browserName === 'webkit', 'WebKit refuses a Secure cookie on http://localhost');

  test.describe('without JavaScript', () => {
    test.use({ javaScriptEnabled: false });

    test('hidden at first, then public, replaced, archived, restored and hidden again', async ({ page, playwright }) => {
      const visitor = await playwright.request.newContext({ baseURL: ORIGIN });
      await signIn(page);

      await page.goto('/admin/library/new');
      await expect(heading(page)).toHaveText('קובץ חדש');
      await expect(field(page, 'קטגוריה')).toHaveCount(0);
      await expect(radio(page, 'לא גלוי')).toBeChecked();
      await expectNoHorizontalOverflow(page);
      await fillNewItem(page, pdf(FIRST));
      await submitUpload(page);
      await expect(page).toHaveURL(/\/admin\/library/);
      expect(page.url()).not.toContain('error=');

      await page.goto('/admin/library');
      await expect(heading(page)).toHaveText('ספרייה');
      await expect(page.getByRole('listitem').filter({ hasText: TITLE })).toContainText('לא גלוי');
      await expectNoHorizontalOverflow(page);
      const itemPath = await openItem(page);
      await expectNoHorizontalOverflow(page);
      const [first = ''] = await downloadHrefs(page);
      expect(first).toMatch(/^\/files\/[0-9a-f-]{36}$/);
      await expectNotPublic(visitor, [first]);
      const own = await visitor.get(first, { headers: { Cookie: await sessionCookie(page) } });
      expect(own.status()).toBe(200);
      expect(await own.text()).toContain(FIRST);

      await radio(page, 'גלוי לכולם').check();
      await submitUpload(page, button(page, 'שמירה'));
      await page.goto('/library');
      await expect(page.locator('main')).toContainText(TITLE);
      await expectNoHorizontalOverflow(page);
      await field(page, 'חיפוש').fill('אין כזה');
      await field(page, 'חיפוש').press('Enter');
      await expect(page.locator('main a[href^="/files/"]')).toHaveCount(0);
      await field(page, 'חיפוש').fill('secret-title');
      await field(page, 'חיפוש').press('Enter');
      const link = page.locator(`main a[href="${first}"]`);
      await expect(link).toHaveCount(1);
      expect((await link.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
      const served = await visitor.get(first);
      expect(served.status()).toBe(200);
      expect(served.headers()['content-type']).toBe('application/pdf');
      expect(served.headers()['content-disposition']).toMatch(/^attachment/);
      expect(served.headers()['x-content-type-options']).toBe('nosniff');
      await page.goto('/');
      await expect(page.locator('main a[href="/library"]').first()).toBeVisible();

      await page.goto(itemPath);
      await fileForm(page).locator('input[type="file"]').setInputFiles(pdf(SECOND));
      await submitUpload(page, fileSubmit(page));
      await page.goto(itemPath);
      const versions = await downloadHrefs(page);
      expect(new Set(versions).size).toBe(2);
      const second = versions.find((href) => href !== first) ?? '';
      expect((await visitor.get(first)).status()).toBe(404);
      expect(await (await visitor.get(second)).text()).toContain(SECOND);

      const archive = page.locator('main details').filter({ hasText: 'העברה לארכיון' });
      await archive.locator('summary').click();
      await submitUpload(page, archive.getByRole('button'));
      await expect(page).toHaveURL(/\/admin\/library$/);
      const archivedLink = page.locator('#archived-files').getByRole('link', { name: TITLE, exact: true });
      await expect(archivedLink).toHaveAttribute('href', itemPath);
      await expectNotPublic(visitor, [first, second]);

      await archivedLink.click();
      await expect(page.getByText('הקובץ בארכיון ואינו מוצג לציבור.')).toBeVisible();
      expect(await downloadHrefs(page)).toEqual(versions);
      await submitUpload(page, button(page, 'שחזור הקובץ'));
      await expect(page).toHaveURL(/\/admin\/library$/);
      await expect(page.locator('#archived-files')).toHaveCount(0);
      await expect(page.getByRole('link', { name: TITLE, exact: true })).toHaveAttribute('href', itemPath);
      expect((await visitor.get(first)).status()).toBe(404);
      const restored = await visitor.get(second);
      expect(restored.status()).toBe(200);
      expect(await restored.body()).toEqual(pdf(SECOND).buffer);

      await page.goto(itemPath);
      await expect(radio(page, 'גלוי לכולם')).toBeChecked();
      await field(page, 'תיאור').clear();
      await radio(page, 'לא גלוי').check();
      await submitUpload(page, button(page, 'שמירה'));
      await expect(page).toHaveURL(/\/admin\/library$/);
      await expect(page.getByRole('listitem').filter({ hasText: TITLE })).toContainText('לא גלוי');
      await expectNotPublic(visitor, [first, second]);
      await page.goto(itemPath);
      await expect(field(page, 'תיאור')).toHaveValue('');
      expect(await downloadHrefs(page)).toEqual(versions);
      await visitor.dispose();
    });
  });

  test('a file that is not what its name says is refused with a message, and nothing is added', async ({ page }) => {
    await signIn(page);
    for (const [file, code] of [
      [{ name: 'a.pdf', mimeType: 'application/pdf', buffer: Buffer.from('<!DOCTYPE html><script></script>') }, 'content_mismatch'],
      [{ name: 'a.html', mimeType: 'text/html', buffer: Buffer.from('<!DOCTYPE html>') }, 'type_not_allowed'],
    ] as const) {
      await fillNewItem(page, file);
      await submitUpload(page);
      await expect(page).toHaveURL(new RegExp(`error=${code}`));
      await expect(page.getByRole('alert').filter({ hasText: /[א-ת]/ }).first()).toBeVisible();
      await expectNoHorizontalOverflow(page);
    }
    await page.goto('/admin/library');
    await expect(page.getByRole('link', { name: TITLE })).toHaveCount(0);
  });

  test('the upload addresses refuse a stranger, a foreign origin and an oversized body', async ({ page, playwright }) => {
    const visitor = await playwright.request.newContext({ baseURL: ORIGIN });
    await signIn(page);
    await page.goto('/admin/library/new');
    const create = (await fileForm(page).getAttribute('action')) ?? '';
    expect(create).toMatch(/^\/admin\/library\/upload/);
    await fillNewItem(page, pdf(FIRST));
    await submitUpload(page);
    await openItem(page);
    const replace = (await fileForm(page).getAttribute('action')) ?? '';
    expect(replace).toMatch(/^\/admin\/library\/upload/);
    const before = await downloadHrefs(page);
    const cookie = await sessionCookie(page);

    for (const url of [create, replace]) {
      expect((await post(visitor, url, ORIGIN)).status(), url).toBe(401);
      expect((await post(visitor, url, ORIGIN, 'admin_session=1.forged')).status(), url).toBe(401);
      expect((await post(visitor, url, 'https://evil.example', cookie)).status(), url).toBe(403);
      const large = await postHeadersOnly(url, cookie);
      expect(large.status, url).toBe(303);
      expect(large.location, url).toContain('error=too_large');
    }
    await page.goto('/admin/library');
    await expect(page.getByRole('link', { name: TITLE })).toHaveCount(1);
    await openItem(page);
    expect(await downloadHrefs(page)).toEqual(before);
    await visitor.dispose();
  });
});
