import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { expect, test, type Browser, type Locator, type Page, type TestInfo } from '@playwright/test';
import { auditLog, protocol } from '@/db/schema';
import { createDb, type Db } from '@/db/client';
import { e2eDatabaseUrl } from './env';
import { expectNoHorizontalOverflow } from './helpers';
import { resetAndSeed } from './setup-db';

/** The synthetic password whose hash playwright.config.ts gives the server (as in admin.spec.ts). */
const PASSWORD = 'e2e-synthetic-password-1';
const UNKNOWN = '30000000-0000-4000-8000-000000000099';
const ORIGIN = 'http://localhost:3100';
const LOGIN_URL = /\/admin\/login$/;
const TITLE = 'תקנון לבדיקה';
const SECRET = 'SECRET-PROTOCOL-TEXT';
const BODY = `${SECRET} שורה ראשונה\nשורה שנייה לבדיקה`;
const PDF = { name: 'פרוטוקול לבדיקה.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n% test\n%%EOF\n') };

/** One server allows 5 sign-ins per address, so each test, project and retry has its own. */
function callerHeaders(testInfo: TestInfo): Record<string, string> {
  const seed = `protocols:${testInfo.project.name}:${testInfo.testId}:${testInfo.retry}:${testInfo.repeatEachIndex}`;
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
const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true });
const field = (page: Page, label: string) => page.getByLabel(label, { exact: true });
const show = (page: Page) => page.getByRole('checkbox', { name: 'להציג לציבור', exact: true });
const heading = (page: Page) => page.getByRole('heading', { level: 1 });
const summary = (page: Page, text: string) => page.locator('summary').filter({ hasText: new RegExp(`^\\s*${text}\\s*$`) });
const row = (scope: Page | Locator, title: string) => scope.getByRole('listitem').filter({ hasText: title });
const homeLink = (page: Page) => page.locator('main a[href="/protocols"]');
const text = (page: Page) => field(page, 'טקסט (לא חובה אם מצורף קובץ)');
const fileInput = (page: Page) => field(page, 'קובץ מצורף');

function inDays(days: number): string {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date());
  return new Date(Date.parse(`${today}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

async function withDb<T>(run: (db: Db) => Promise<T>): Promise<T> {
  const { db, close } = createDb(e2eDatabaseUrl());
  try {
    return await run(db);
  } finally {
    await close();
  }
}

async function stored() {
  const rows = await withDb((db) => db.select().from(protocol));
  expect(rows).toHaveLength(1);
  const [found] = rows;
  if (!found) throw new Error('No protocol');
  return found;
}

async function signIn(page: Page): Promise<void> {
  await page.goto('/admin/login');
  await field(page, 'סיסמה').fill(PASSWORD);
  await button(page, 'כניסה').click();
  await expect(page).toHaveURL(/\/admin$/);
}

/** Clicks and waits for the server's answer and the page that follows it. */
async function submit(page: Page, target: Locator): Promise<void> {
  await Promise.all([page.waitForResponse((response) => response.request().method() === 'POST'), target.click()]);
  await page.waitForLoadState('load');
}

/** For the protocol form: a plain multipart post, so a new page always follows. */
async function upload(page: Page, target: Locator): Promise<void> {
  await Promise.all([page.waitForEvent('load'), target.click()]);
}

/** Adds a protocol (D-052): a title and a day, then the text; no event is needed. */
async function addProtocol(page: Page, values: { body?: string; file?: typeof PDF; visible?: boolean } = {}): Promise<void> {
  await page.goto('/admin/protocols/new');
  await field(page, 'מה זה? (כותרת קצרה)').fill(TITLE);
  await field(page, 'תאריך').fill(inDays(-10));
  await text(page).fill(values.body ?? 'תוכן לבדיקה');
  if (values.file) await fileInput(page).setInputFiles(values.file);
  if (values.visible) await show(page).check();
  await upload(page, button(page, 'שמירה'));
  await expect(page).toHaveURL(/\/admin\/protocols\/[0-9a-f-]{36}\?saved=1$/);
}

async function openProtocol(page: Page, title = TITLE): Promise<void> {
  await page.goto('/admin/protocols');
  await link(page, title).click();
  await expect(page).toHaveURL(/\/admin\/protocols\/[0-9a-f-]{36}/);
}

async function visitor(browser: Browser): Promise<{ page: Page; close(): Promise<void> }> {
  const context = await browser.newContext({ baseURL: ORIGIN, serviceWorkers: 'block' });
  return { page: await context.newPage(), close: () => context.close() };
}

/** Nothing about the protocol reaches a visitor: list, home, event pages, page data or direct addresses. */
async function expectHidden(page: Page, id: string, fileId: string | null): Promise<void> {
  expect((await page.goto(`/protocols/${id}`))?.status()).toBe(404);
  await expect(page.getByText(SECRET)).toHaveCount(0);
  if (fileId) expect((await page.request.get(`/files/${fileId}`)).status()).toBe(404);

  await page.goto('/');
  await expect(homeLink(page)).toHaveCount(0);
  await page.goto('/protocols');
  await expect(page.locator('main')).not.toContainText(TITLE);

  const paths = ['/', '/protocols', '/events', `/protocols/${id}`];
  for (const path of paths) {
    for (const headers of [{}, { RSC: '1' }]) {
      const body = await (await page.request.get(path, { headers })).text();
      expect(body, path).not.toContain(SECRET);
      if (path !== `/protocols/${id}`) expect(body, path).not.toContain(`/protocols/${id}`);
      if (fileId) expect(body, path).not.toContain(fileId);
    }
  }
}

test.describe('protocols without a session', () => {
  test('admin pages lead to the login, the public list is empty and unknown addresses are not found', async ({ page }) => {
    for (const path of ['/admin/protocols', `/admin/protocols/${UNKNOWN}`]) {
      await page.goto(path);
      await expect(page).toHaveURL(LOGIN_URL);
    }
    await page.goto('/');
    await expect(homeLink(page)).toHaveCount(0);
    expect((await page.goto('/protocols'))?.status()).toBe(200);
    await expect(heading(page)).toHaveText('פרוטוקולים');
    await expectNoHorizontalOverflow(page);
    for (const path of [`/protocols/${UNKNOWN}`, '/protocols/not-a-uuid', `/files/${UNKNOWN}`, '/files/not-a-uuid']) {
      expect((await page.request.get(path)).status(), path).toBe(404);
    }
  });
});

test.describe('the signed-in admin keeps the protocols', () => {
  test.skip(({ browserName }) => browserName === 'webkit', 'WebKit refuses a Secure cookie on http://localhost');

  test('is hidden by default, then published, archived, restored and hidden again', async ({ page, browser }) => {
    await signIn(page);

    await page.goto('/admin');
    await page.locator('main').getByRole('link', { name: 'פרוטוקולים', exact: true }).click();
    await expect(heading(page)).toHaveText('פרוטוקולים');
    await expect(page.locator('main')).toContainText('אין פרוטוקולים להצגה.');
    // The list is of protocols, not of events (D-052): no event title and no "missing" mark.
    await expect(page.locator('main')).not.toContainText('חסר פרוטוקול');
    await expectNoHorizontalOverflow(page);

    await link(page, 'פרוטוקול חדש').click();
    await expect(page).toHaveURL(/\/admin\/protocols\/new$/);
    await expect(show(page)).not.toBeChecked();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    expect((await button(page, 'שמירה').boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await expectNoHorizontalOverflow(page);
    // Title and day are required: nothing is saved without them.
    await text(page).fill(BODY);
    const title = field(page, 'מה זה? (כותרת קצרה)');
    const date = field(page, 'תאריך');
    await expect(title.and(page.locator('input:invalid'))).toHaveCount(1);
    await expect(date.and(page.locator('input:invalid'))).toHaveCount(1);
    await button(page, 'שמירה').click();
    await expect(title).toBeFocused();
    await title.fill(TITLE);
    await button(page, 'שמירה').click();
    await expect(date).toBeFocused();
    await expect(page).toHaveURL(/\/admin\/protocols\/new$/);
    await expect(text(page)).toHaveValue(BODY);
    expect(await withDb((db) => db.select().from(protocol))).toHaveLength(0);
    await addProtocol(page, { body: BODY, file: PDF });

    const created = await stored();
    expect(created).toMatchObject({ visible: false, version: 1 });
    const { id, fileId } = created;
    if (!fileId) throw new Error('The file was not attached');

    await page.goto('/admin/protocols');
    await expect(row(page, TITLE)).toContainText('לא גלוי');
    await expect(row(page, TITLE)).toContainText('עם קובץ');
    // The admin may download a hidden protocol's file.
    expect(await page.evaluate(async (path) => (await fetch(path)).status, `/files/${fileId}`)).toBe(200);

    const guest = await visitor(browser);
    try {
      await expectHidden(guest.page, id, fileId);

      await openProtocol(page);
      await expect(text(page)).toHaveValue(BODY);
      await show(page).check();
      await upload(page, button(page, 'שמירה'));
      // Saving without a new upload keeps the file.
      expect(await stored()).toMatchObject({ visible: true, fileId, version: 2 });

      await guest.page.goto('/');
      await expect(homeLink(guest.page)).toHaveCount(1);
      await guest.page.goto('/protocols');
      await expect(heading(guest.page)).toHaveText('פרוטוקולים');
      await expectNoHorizontalOverflow(guest.page);
      await guest.page.locator(`main a[href="/protocols/${id}"]`).first().click();
      await expect(heading(guest.page)).toContainText(TITLE);
      await expect(guest.page.getByText('שורה שנייה לבדיקה')).toBeVisible();
      expect(await guest.page.locator('main').innerText()).toMatch(/שורה ראשונה\s*\n\s*שורה שנייה/);
      await expect(guest.page.locator(`main a[href="/files/${fileId}"]`)).toHaveCount(1);
      await expectNoHorizontalOverflow(guest.page);
      const download = await guest.page.request.get(`/files/${fileId}`);
      expect(download.status()).toBe(200);
      expect(download.headers()['content-type']).toBe('application/pdf');
      expect(download.headers()['content-disposition']).toMatch(/^attachment/);
      expect(download.headers()['x-content-type-options']).toBe('nosniff');
      expect(download.headers()['cache-control']).toBe('no-store');
      expect(await download.body()).toEqual(PDF.buffer);

      await openProtocol(page);
      await summary(page, 'העברה לארכיון').click();
      await submit(page, page.locator('details[open]').getByRole('button'));
      expect(await stored()).toMatchObject({ status: 'archived' });
      await expectHidden(guest.page, id, fileId);

      await openProtocol(page);
      await submit(page, page.getByRole('button', { name: /שחזור|החזרה|החזרת/ }));
      expect(await stored()).toMatchObject({ status: 'active', visible: true });
      expect((await guest.page.goto(`/protocols/${id}`))?.status()).toBe(200);

      await openProtocol(page);
      await expect(show(page)).toBeChecked();
      await show(page).uncheck();
      await upload(page, button(page, 'שמירה'));
      expect(await stored()).toMatchObject({ visible: false, fileId });
      await expectHidden(guest.page, id, fileId);
    } finally {
      await guest.close();
    }

    const log = await withDb((db) => db.select().from(auditLog));
    expect(log.filter((entry) => entry.targetType === 'protocol' && entry.targetId === id).length).toBeGreaterThanOrEqual(5);
    expect(JSON.stringify(log)).not.toContain(SECRET);
  });

  test('a form opened before another change does not overwrite it', async ({ page, context }) => {
    await signIn(page);
    await addProtocol(page, { body: 'גרסה ראשונה לבדיקה' });

    await openProtocol(page);
    const second = await context.newPage();
    await openProtocol(second);
    await text(page).fill('השינוי הקודם');
    await upload(page, button(page, 'שמירה'));
    await text(second).fill('השינוי המאוחר');
    await show(second).check();
    await upload(second, button(second, 'שמירה'));

    expect(await stored()).toMatchObject({ body: 'השינוי הקודם', visible: false, version: 2 });
  });

  test('replacing the attachment updates the public download and keeps the previous file for the admin', async ({
    page,
    browser,
  }) => {
    const replacement = {
      ...PDF,
      name: 'פרוטוקול מעודכן לבדיקה.pdf',
      buffer: Buffer.from('%PDF-1.4\n% replacement\n%%EOF\n'),
    };
    const renamed = 'פרוטוקול מתוקן לבדיקה';
    const revisedDate = inDays(-8);
    await signIn(page);
    await addProtocol(page, { body: BODY, file: PDF, visible: true });
    const { id, fileId } = await stored();
    if (!fileId) throw new Error('The original attachment was not saved');
    const oldFile = `/files/${fileId}`;

    const guest = await visitor(browser);
    try {
      await guest.page.goto(`/protocols/${id}`);
      await expect(guest.page.getByRole('link', { name: 'הורדת הקובץ' })).toHaveAttribute('href', oldFile);

      await field(page, 'מה זה? (כותרת קצרה)').fill(renamed);
      await field(page, 'תאריך').fill(revisedDate);
      await text(page).clear();
      await fileInput(page).setInputFiles(replacement);
      await upload(page, button(page, 'שמירה'));
      await expect(page).toHaveURL(new RegExp(`/admin/protocols/${id}\\?saved=2$`));

      await guest.page.goto('/protocols');
      await expect(row(guest.page, TITLE)).toHaveCount(0);
      await expect(row(guest.page, renamed).locator('time')).toHaveAttribute('datetime', revisedDate);
      await row(guest.page, renamed).getByRole('link').click();
      await expect(guest.page).toHaveURL(new RegExp(`/protocols/${id}$`));
      await expect(heading(guest.page)).toHaveText(renamed);
      await expect(guest.page.locator('main')).not.toContainText(SECRET);
      await expect(guest.page.getByText(replacement.name, { exact: true })).toBeVisible();
      const downloadLink = guest.page.getByRole('link', { name: 'הורדת הקובץ' });
      await expect(downloadLink).not.toHaveAttribute('href', oldFile);
      const [download] = await Promise.all([guest.page.waitForEvent('download'), downloadLink.click()]);
      expect(await readFile(await download.path())).toEqual(replacement.buffer);
      expect((await guest.page.request.get(oldFile)).status()).toBe(404);

      await openProtocol(page, renamed);
      await expect(field(page, 'תאריך')).toHaveValue(revisedDate);
      await expect(text(page)).toHaveValue('');
      const retained = await page.evaluate(async (url) => {
        const response = await fetch(url);
        return { status: response.status, contents: await response.text() };
      }, oldFile);
      expect(retained).toEqual({ status: 200, contents: PDF.buffer.toString() });
    } finally {
      await guest.close();
    }
  });

  test('the upload refuses a missing session, a foreign origin and a disguised file', async ({ page, context, request }) => {
    await signIn(page);
    await page.goto('/admin/protocols/new');
    await field(page, 'מה זה? (כותרת קצרה)').fill(TITLE);
    await field(page, 'תאריך').fill(inDays(-10));
    await text(page).fill(BODY);
    await fileInput(page).setInputFiles({ ...PDF, buffer: Buffer.from('<html>not a pdf</html>') });
    await upload(page, button(page, 'שמירה'));
    expect(await withDb((db) => db.select().from(protocol))).toHaveLength(0);

    await page.goto('/admin/protocols/new');
    await field(page, 'מה זה? (כותרת קצרה)').fill(TITLE);
    await field(page, 'תאריך').fill(inDays(-10));
    await text(page).fill(BODY);
    const form = page.locator('form').filter({ has: page.locator('input[type="file"]') });
    const action = await form.evaluate((element) => (element as HTMLFormElement).action);
    const multipart: Record<string, string | typeof PDF> = { file: PDF };
    for (const [name, value] of await form.evaluate((element) =>
      [...new FormData(element as HTMLFormElement).entries()].filter(
        (entry): entry is [string, string] => typeof entry[1] === 'string',
      ),
    )) {
      multipart[name] = value;
    }

    const anonymous = await request.post(action, { multipart, headers: { Origin: ORIGIN }, maxRedirects: 0 });
    expect(anonymous.status()).toBe(401);
    const cookie = (await context.cookies()).map((entry) => `${entry.name}=${entry.value}`).join('; ');
    const foreign = await request.post(action, {
      multipart,
      headers: { Origin: 'https://attacker.example', Cookie: cookie },
      maxRedirects: 0,
    });
    expect(foreign.status()).toBe(403);
    expect(await withDb((db) => db.select().from(protocol))).toHaveLength(0);

    await context.clearCookies();
    await upload(page, button(page, 'שמירה'));
    expect(await withDb((db) => db.select().from(protocol))).toHaveLength(0);
  });

  test('works with JavaScript off', async ({ browser }, testInfo) => {
    const context = await browser.newContext({
      javaScriptEnabled: false,
      serviceWorkers: 'block',
      extraHTTPHeaders: callerHeaders(testInfo),
      baseURL: ORIGIN,
      viewport: testInfo.project.use.viewport ?? null,
    });
    const page = await context.newPage();
    try {
      await signIn(page);
      await addProtocol(page, { body: BODY, visible: true });
      const { id } = await stored();
      await page.goto('/protocols');
      await page.locator(`main a[href="/protocols/${id}"]`).first().click();
      await expect(page.getByText('שורה שנייה לבדיקה')).toBeVisible();
    } finally {
      await context.close();
    }
  });
});
