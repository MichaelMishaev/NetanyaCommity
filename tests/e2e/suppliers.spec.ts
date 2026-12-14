import { expect, test, type Page } from '@playwright/test';
import { asc, eq } from 'drizzle-orm';
import { createHash } from 'node:crypto';
import { createDb } from '@/db/client';
import { supplierRevision } from '@/db/schema';
import { assertE2eDatabaseUrl, e2eDatabaseUrl } from './env';
import { FULL_VENDOR, LONG_VENDOR_NAME } from './fixtures/seed-data';
import { expectNoHorizontalOverflow, uniqueVendorName, vendorIdFromUrl } from './helpers';

// Each test has its own login rate-limit bucket, as in the other admin specs.
test.beforeEach(async ({ context }, testInfo) => {
  const seed = `${testInfo.project.name}:${testInfo.testId}:${testInfo.retry}:${testInfo.repeatEachIndex}`;
  const [a = 0, b = 0, c = 0] = createHash('sha256').update(seed).digest();
  await context.setExtraHTTPHeaders({ 'X-Forwarded-For': `10.${a}.${b}.${c}` });
});

// The vendor form's helpers live here, with the form's labels and buttons (UX-S3, UX-P4).
const LABELS = { name: 'שם הספק', address: 'כתובת (לא חובה)', phone: 'טלפון (לא חובה)' } as const;

type VendorInput = { name: string; address?: string; phone?: string };

/** Fills the vendor form (add or edit); fields left undefined are not touched. */
async function fillVendorForm(page: Page, input: Partial<VendorInput>): Promise<void> {
  for (const field of ['name', 'address', 'phone'] as const) {
    const value = input[field];
    if (value !== undefined) await page.getByLabel(LABELS[field], { exact: true }).fill(value);
  }
}

/** Every vendor needs a type; this one is in the synthetic seed. */
const tickType = (page: Page, name = 'סוג בדיקה ראשון') => page.getByText(name, { exact: true }).click();

const submitNew = (page: Page) => page.getByRole('button', { name: 'הוספת הספק', exact: true }).click();
const submitEdit = (page: Page) => page.getByRole('button', { name: 'שמירת השינויים', exact: true }).click();
const saveAnyway = (page: Page) => page.getByRole('button', { name: 'שמירה בכל זאת', exact: true }).click();

async function openAdminVendor(page: Page, name: string): Promise<void> {
  await page.goto('/admin/login');
  await page.getByLabel('סיסמה', { exact: true }).fill('e2e-synthetic-password-1');
  await page.getByRole('button', { name: 'כניסה', exact: true }).click();
  await page.waitForURL(/\/admin$/);
  await page.goto('/admin/suppliers');
  await page.getByRole('link', { name, exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
}

/** Adds a vendor through the form and returns its id (from the detail page URL). */
async function createVendor(page: Page, input: VendorInput): Promise<string> {
  await page.goto('/suppliers/new');
  await expect(page.getByRole('heading', { level: 1, name: 'הוספת ספק' })).toBeVisible();
  await fillVendorForm(page, input);
  await tickType(page);
  await submitNew(page);
  await page.waitForURL(/\/suppliers\/[^/?]+\?saved=1/);
  return vendorIdFromUrl(page.url());
}

/** Opens the edit page of a vendor: the title "עריכת ספק" with the vendor's name under it (UX-P6). */
async function openEdit(page: Page, id: string, name: string): Promise<void> {
  await page.goto(`/suppliers/${id}/edit`);
  await expect(page.getByRole('heading', { level: 1, name: 'עריכת ספק' })).toBeVisible();
  await expect(page.locator('main').getByText(name, { exact: true })).toBeVisible();
}

/** Public saves retain revisions in the isolated test database, ordered from creation to the latest edit. */
async function readRevisions(id: string) {
  const url = e2eDatabaseUrl();
  assertE2eDatabaseUrl(url);
  const { db, close } = createDb(url);
  try {
    return await db.select({
      revision: supplierRevision.revision,
      action: supplierRevision.action,
      address: supplierRevision.address,
      phone: supplierRevision.phone,
      editorName: supplierRevision.editorName,
    }).from(supplierRevision)
      .where(eq(supplierRevision.supplierId, id))
      .orderBy(asc(supplierRevision.revision));
  } finally {
    await close();
  }
}

/** The vendor page's contact details (the address and the phone link). */
const contactDetails = (page: Page) => page.locator('main dl');

test.describe('vendors: long names and missing values (Review Focus 5)', () => {
  test('a vendor without a type is listed under "עוד ספקים", its missing phone said in words', async ({ page }) => {
    await page.goto('/suppliers/types/other');
    await expect(page.getByRole('heading', { level: 1, name: 'עוד ספקים' })).toBeVisible();
    const row = page.getByRole('listitem').filter({ hasText: LONG_VENDOR_NAME });
    await expect(row.getByText('לא צוין טלפון')).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });

  test('the detail and edit pages of the long-named vendor do not scroll sideways', async ({ page }) => {
    await page.goto('/suppliers/types/other');
    await page.getByRole('link', { name: LONG_VENDOR_NAME, exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText(LONG_VENDOR_NAME);
    await expect(page.locator('#history')).toHaveCount(0);
    await expectNoHorizontalOverflow(page);

    await page.getByRole('link', { name: 'עריכה', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'עריכת ספק' })).toBeVisible();
    await expect(page.locator('main').getByText(LONG_VENDOR_NAME, { exact: true })).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });
});

test.describe('vendors: add', () => {
  test('adds a vendor, shows the formatted phone and confirmation, and records a private creation revision', async ({ page }, testInfo) => {
    const name = uniqueVendorName(testInfo, 'ספק חדש');
    const id = await createVendor(page, { name, phone: '0533202289' });

    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
    await expect(page.locator('[dir="ltr"]').filter({ hasText: '053-3202289' }).first()).toBeVisible();
    const notice = page.getByRole('status').filter({ hasText: 'הספק נוסף' });
    await expect(notice).toBeVisible();
    // Focus moves to the notice, so a screen reader reads it (UX-P3).
    await expect(notice).toBeFocused();
    await expect(page.locator('#history')).toHaveCount(0);
    expect(await readRevisions(id)).toEqual([
      { revision: 1, action: 'create', address: null, phone: '053-3202289', editorName: null },
    ]);
    await expectNoHorizontalOverflow(page);
  });

  test('rejects a phone without the leading 0 and keeps what was typed', async ({ page }, testInfo) => {
    const name = uniqueVendorName(testInfo, 'ספק טלפון שגוי');
    await page.goto('/suppliers/new');
    await fillVendorForm(page, { name, phone: '533202289' });
    await tickType(page);
    await submitNew(page);

    await expect(page.getByText('מספר הטלפון לא תקין')).toBeVisible();
    await expect(page).toHaveURL(/\/suppliers\/new$/);
    await expect(page.getByLabel(LABELS.name, { exact: true })).toHaveValue(name);
    // The short error and the examples, both linked to the field (UX-S4).
    await expect(page.getByLabel(LABELS.phone, { exact: true })).toHaveAccessibleDescription(
      'לדוגמה 09-1234567 או 053-1234567 מספר הטלפון לא תקין',
    );
  });

  test('rejects a name that differs from an existing one only by the quote variant', async ({ page }) => {
    // The seeded vendor is "מתנ״ס בדיקה" (gershayim); here it is typed with a plain double quote.
    expect(FULL_VENDOR.name).toContain('״');
    await page.goto('/suppliers/new');
    await fillVendorForm(page, { name: FULL_VENDOR.name.replace('״', '"') });
    await tickType(page);
    await submitNew(page);

    await expect(page.getByText('ספק בשם הזה כבר קיים')).toBeVisible();
    await expect(page.getByRole('link', { name: 'לספק הקיים' })).toHaveAttribute('href', /^\/suppliers\/[^/]+$/);
    await expect(page).toHaveURL(/\/suppliers\/new$/);
  });
});

test.describe('vendors: the form says what is public and optional (UX-M2, UX-S3)', () => {
  test('labels the vendor’s fields apart from the visitor’s name, and explains who can see the name', async ({ page }) => {
    await page.goto('/suppliers/new');
    for (const label of [...Object.values(LABELS), 'השם שלך (לא חובה)']) {
      await expect(page.getByLabel(label, { exact: true })).toBeVisible();
    }
    await expect(page.getByLabel('השם שלך (לא חובה)', { exact: true })).toHaveAccessibleDescription(
      'יוצג למנהלים בלבד בהיסטוריית השינויים. אפשר להשאיר ריק או לכתוב שם פרטי בלבד.',
    );
    await expect(page.getByText('השינוי יופיע מיד באתר ויישמר בהיסטוריה.')).toBeVisible();
  });
});

test.describe('vendors: a way back at the top of the sub-pages (UX-S8)', () => {
  test('add, details and edit start the top bar with "ספקים", back to the list; the list itself has none', async ({ page }, testInfo) => {
    const name = uniqueVendorName(testInfo, 'ספק חזרה');
    const id = await createVendor(page, { name });

    for (const path of ['/suppliers/new', `/suppliers/${id}`, `/suppliers/${id}/edit`]) {
      await page.goto(path);
      const first = page.getByRole('banner').getByRole('link').first();
      await expect(first).toHaveAccessibleName('ספקים');
      await expect(first).toHaveAttribute('href', '/suppliers');
    }

    await page.goto('/suppliers');
    await expect(page.getByRole('banner').getByRole('link', { name: 'ספקים', exact: true })).toHaveCount(0);
    await expect(page.getByRole('navigation').getByRole('link', { name: 'ספקים', exact: true })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });
});

test.describe('vendors: edit', () => {
  test('a signed-out visitor can edit and save directly from the public directory', async ({ page }, testInfo) => {
    const name = uniqueVendorName(testInfo, 'ספק לעריכה מהרשימה');
    const address = 'רחוב הבדיקה 7';
    const id = await createVendor(page, { name });

    await page.goto(`/suppliers?q=${encodeURIComponent(name)}`);
    const edit = page.getByRole('link', { name: `עריכה של ${name}`, exact: true });
    await expect(edit).toHaveAttribute('href', `/suppliers/${id}/edit`);
    await expectNoHorizontalOverflow(page);
    await edit.click();
    await expect(page.getByRole('heading', { level: 1, name: 'עריכת ספק' })).toBeVisible();
    expect((await page.context().cookies()).some((cookie) => cookie.name === 'admin_session')).toBe(false);

    await fillVendorForm(page, { address });
    await submitEdit(page);
    await page.waitForURL(/\?saved=1/);
    await expect(contactDetails(page)).toContainText(address);
  });

  test('editing preserves the private revision and serves current details in public HTML', async ({ page, request }, testInfo) => {
    const name = uniqueVendorName(testInfo, 'ספק עריכה');
    const oldAddress = 'רחוב הישן 1';
    const newAddress = 'רחוב החדש 2';
    const id = await createVendor(page, { name, address: oldAddress });

    await openEdit(page, id, name);
    const editorName = 'עורך בדיקה פרטי';
    await fillVendorForm(page, { address: newAddress });
    await page.getByLabel('השם שלך (לא חובה)', { exact: true }).fill(editorName);
    await submitEdit(page);

    await page.waitForURL(/\?saved=1/);
    await expect(page.getByRole('status').filter({ hasText: 'השינוי נשמר' })).toBeVisible();
    await expect(contactDetails(page)).toContainText(newAddress);
    await expect(page.getByRole('link', { name: 'עריכה', exact: true })).toHaveAttribute('href', `/suppliers/${id}/edit`);
    expect(await readRevisions(id)).toEqual([
      { revision: 1, action: 'create', address: oldAddress, phone: null, editorName: null },
      { revision: 2, action: 'update', address: newAddress, phone: null, editorName },
    ]);

    for (const path of ['/suppliers', `/suppliers/${id}`]) {
      const response = await request.get(path);
      expect(response.status()).toBe(200);
      const markup = await response.text();
      expect(markup).toContain(newAddress);
      expect.soft(markup.includes(oldAddress), `past address in ${path}`).toBe(false);
      expect.soft(markup.includes(editorName), `editor name in ${path}`).toBe(false);
    }

    const adminPage = await request.get(`/admin/suppliers/${id}`, { maxRedirects: 0 });
    expect(adminPage.status()).toBe(307);
    const redirect = adminPage.headers().location;
    expect(new URL(redirect ?? '', adminPage.url()).pathname).toBe('/admin/login');
    const deniedMarkup = await adminPage.text();
    expect(deniedMarkup).not.toContain(oldAddress);
    expect(deniedMarkup).not.toContain(editorName);
  });

  test('saving without a change says so and adds no history entry', async ({ page }, testInfo) => {
    const name = uniqueVendorName(testInfo, 'ספק ללא שינוי');
    const id = await createVendor(page, { name, address: 'רחוב קבוע 3' });

    await openEdit(page, id, name);
    await submitEdit(page);

    await page.waitForURL(/\?unchanged=1/);
    await expect(page.getByRole('status').filter({ hasText: 'לא שונה דבר' })).toBeVisible();
    expect(await readRevisions(id)).toHaveLength(1);
  });
});

test('the admin can review private history and replace a hidden current revision', async ({ page, browserName, request }, testInfo) => {
  test.skip(browserName === 'webkit', 'WebKit refuses a Secure cookie on http://localhost');

  const name = uniqueVendorName(testInfo, 'ספק היסטוריה פרטית');
  const previousAddress = 'כתובת קודמת 47';
  const currentAddress = 'כתובת עדכנית 48';
  const editorName = 'עורך פרטי לבדיקת מנהל';
  const id = await createVendor(page, { name, address: previousAddress });

  await openEdit(page, id, name);
  await fillVendorForm(page, { address: currentAddress });
  await page.getByLabel('השם שלך (לא חובה)', { exact: true }).fill(editorName);
  await submitEdit(page);
  await page.waitForURL(/\?saved=1/);

  await page.goto('/admin/login');
  await page.getByLabel('סיסמה', { exact: true }).fill('e2e-synthetic-password-1');
  await page.getByRole('button', { name: 'כניסה', exact: true }).click();
  await page.waitForURL(/\/admin$/);

  await page.goto(`/admin/suppliers/${id}`);
  const history = page.getByRole('region', { name: 'היסטוריית שינויים' });
  await expect(history).toContainText(previousAddress);
  await expect(history).toContainText(currentAddress);
  await expect(history).toContainText(editorName);

  // Only the current revision must be replaced or archived when it is hidden.
  const currentRevisionControls = history.locator('details').filter({
    has: page.locator('select[name="replacement"]'),
  });
  await currentRevisionControls.getByText('הסתרת גרסה', { exact: true }).click();
  await currentRevisionControls.getByLabel('מה יוצג במקום הגרסה הנוכחית?').selectOption({ label: 'גרסה 1' });
  await currentRevisionControls.getByLabel('סיבה לפעולה').fill('תיקון כתובת שהוזנה בטעות');
  await currentRevisionControls.getByRole('button', { name: 'אישור הסתרה', exact: true }).click();

  await expect(page.getByRole('status').filter({ hasText: /^הפעולה נשמרה\.$/ })).toBeVisible();
  await expect(history.getByText('גרסה מוסתרת', { exact: true })).toBeVisible();
  await expect(history).toContainText(currentAddress);
  expect((await readRevisions(id)).map(({ revision, address }) => [revision, address])).toEqual([
    [1, previousAddress],
    [2, currentAddress],
    [3, previousAddress],
  ]);

  for (const path of ['/suppliers', `/suppliers/${id}`]) {
    const response = await request.get(path);
    expect(response.status()).toBe(200);
    const publicMarkup = await response.text();
    expect(publicMarkup).toContain(previousAddress);
    expect(publicMarkup).not.toContain(currentAddress);
    expect(publicMarkup).not.toContain(editorName);
  }
});

test('keyboard archive confirmation persists and takes the vendor off public routes', async ({ browser, browserName, page, request }, testInfo) => {
  test.skip(browserName === 'webkit', 'WebKit refuses a Secure cookie on http://localhost');

  const name = uniqueVendorName(testInfo, 'ספק לבדיקת ארכיון');
  const address = 'כתובת לבדיקת ארכיון 62';
  const id = await createVendor(page, { name, address });

  await page.goto('/admin/login');
  await page.getByLabel('סיסמה', { exact: true }).fill('e2e-synthetic-password-1');
  await page.getByRole('button', { name: 'כניסה', exact: true }).click();
  await page.waitForURL(/\/admin$/);

  await page.goto(`/admin/suppliers/${id}`);
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expectNoHorizontalOverflow(page);
  const archive = page.locator('details').filter({ has: page.locator('summary').filter({ hasText: /^העברה לארכיון$/ }) });
  const review = archive.locator('summary');
  const reason = archive.getByLabel('סיבה לפעולה');
  const confirm = archive.getByRole('button', { name: 'אישור העברה לארכיון', exact: true });

  await review.press('Enter');
  await expect(reason).toBeVisible();
  await expect(confirm).toBeVisible();
  await reason.focus();
  await page.keyboard.insertText('סיבת בדיקה שלא תישמר');
  await review.press('Enter');
  await expect(reason).toBeHidden();
  expect(await readRevisions(id)).toHaveLength(1);
  const stillPublic = await request.get(`/suppliers/${id}`);
  expect(stillPublic.status()).toBe(200);
  expect(await stillPublic.text()).toContain(address);

  await review.press('Enter');
  await reason.fill('הספק הפסיק לתת שירות');
  await confirm.press('Enter');
  await expect(page.getByRole('status').filter({ hasText: /^הפעולה נשמרה\.$/ })).toBeVisible();
  await page.reload();
  await expect(page.locator('main').getByText('בארכיון', { exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'היסטוריית שינויים' })).toContainText(address);
  expect(await readRevisions(id)).toHaveLength(2);

  const publicList = await request.get('/suppliers');
  expect(publicList.status()).toBe(200);
  expect(await publicList.text()).not.toContain(name);
  for (const path of [`/suppliers/${id}`, `/suppliers/${id}/edit`]) {
    const response = await request.get(path);
    expect(response.status()).toBe(404);
    expect(await response.text()).not.toContain(address);
  }

  const visitor = await browser.newContext({ baseURL: testInfo.project.use.baseURL ?? 'http://localhost:3100' });
  try {
    const duplicate = await visitor.newPage();
    await duplicate.goto('/suppliers/new');
    await fillVendorForm(duplicate, { name });
    await tickType(duplicate);
    await submitNew(duplicate);
    await expect(duplicate.getByText('ספק בשם הזה כבר קיים', { exact: true })).toBeVisible();
    await expect(duplicate.getByRole('link', { name: 'לספק הקיים', exact: true })).toHaveCount(0);
  } finally {
    await visitor.close();
  }
});

test('an admin restores a previous revision and hides the superseded revision without changing the public entry', async ({ browserName, page, request }, testInfo) => {
  test.skip(browserName === 'webkit', 'WebKit refuses a Secure cookie on http://localhost');

  const name = uniqueVendorName(testInfo, 'ספק לשחזור גרסה');
  const previousAddress = 'רחוב קודם 61';
  const changedAddress = 'רחוב שגוי 61';
  const id = await createVendor(page, { name, address: previousAddress });
  await openEdit(page, id, name);
  await fillVendorForm(page, { address: changedAddress });
  await tickType(page);
  await tickType(page, 'סוג בדיקה שני');
  await submitEdit(page);
  await page.waitForURL(/\?saved=1$/);
  await expect(contactDetails(page)).toContainText(changedAddress);
  await expect(page.getByRole('link', { name: 'סוג בדיקה שני', exact: true })).toBeVisible();

  await openAdminVendor(page, name);
  const history = page.getByRole('region', { name: 'היסטוריית שינויים' });
  const original = history.getByRole('listitem').filter({
    has: page.getByText('נוסף לרשימה', { exact: true }),
  });
  const restore = original.locator('details').filter({
    has: page.locator('summary').filter({ hasText: /^שחזור גרסה$/ }),
  });
  await restore.locator('summary').click();
  await restore.getByLabel('סיבה לפעולה').fill('שחזור הכתובת והסוג הקודמים');
  await restore.getByRole('button', { name: 'אישור שחזור', exact: true }).click();
  const saved = page.getByRole('status').filter({ hasText: /^הפעולה נשמרה\.$/ });
  await expect(saved).toBeVisible();
  expect((await readRevisions(id)).map(({ address }) => address)).toEqual([
    previousAddress, changedAddress, previousAddress,
  ]);
  await page.goto(`/suppliers/${id}`);
  await expect(contactDetails(page)).toContainText(previousAddress);
  await expect(contactDetails(page)).not.toContainText(changedAddress);
  await expect(page.getByRole('link', { name: 'סוג בדיקה ראשון', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'סוג בדיקה שני', exact: true })).toHaveCount(0);

  await page.goto(`/admin/suppliers/${id}`);
  const superseded = history.locator('details').filter({
    has: page.locator('input[name="action"][value="hide"]'),
  }).filter({ has: page.locator('input[name="revision"][value="2"]') });
  await superseded.getByText('הסתרת גרסה', { exact: true }).click();
  await expect(superseded.getByLabel('מה יוצג במקום הגרסה הנוכחית?')).toHaveCount(0);
  await superseded.getByLabel('סיבה לפעולה').fill('הסתרת תיקון שגוי מהגרסאות הזמינות לשחזור');
  await superseded.getByRole('button', { name: 'אישור הסתרה', exact: true }).click();
  await expect(saved).toBeVisible();
  await page.reload();
  await expect(history.getByText('גרסה מוסתרת', { exact: true })).toBeVisible();
  await expect(history).toContainText(changedAddress);
  const publicEntry = await request.get(`/suppliers/${id}`);
  expect(publicEntry.status()).toBe(200);
  const markup = await publicEntry.text();
  expect(markup).toContain(previousAddress);
  expect(markup).not.toContain(changedAddress);
});

test('an admin can hide a sole revision and archive the vendor in the same operation', async ({ browserName, page }, testInfo) => {
  test.skip(browserName === 'webkit', 'WebKit refuses a Secure cookie on http://localhost');

  const name = uniqueVendorName(testInfo, 'ספק להסתרה וארכיון');
  const id = await createVendor(page, { name });
  await openAdminVendor(page, name);
  const history = page.getByRole('region', { name: 'היסטוריית שינויים' });
  await history.getByText('הסתרת גרסה', { exact: true }).click();
  await history.getByLabel('מה יוצג במקום הגרסה הנוכחית?').selectOption({ label: 'העברה לארכיון והסתרה' });
  await history.getByLabel('סיבה לפעולה').fill('הגרסה היחידה דורשת הסתרה');
  await history.getByRole('button', { name: 'אישור הסתרה', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: /^הפעולה נשמרה\.$/ })).toBeVisible();

  await page.goto('/admin/suppliers');
  const archived = page.getByRole('link', { name: new RegExp(name) });
  await expect(archived).toContainText('בארכיון');
  await archived.click();
  await expect(history.getByText('גרסה מוסתרת', { exact: true })).toBeVisible();
  await expect(history.getByText('שחזור גרסה', { exact: true })).toHaveCount(0);
  const publicEntry = await page.goto(`/suppliers/${id}`);
  expect(publicEntry?.status()).toBe(404);
  await expect(page.getByRole('heading', { name: 'הספק לא נמצא' })).toBeVisible();
});

test.describe('vendors: two visitors editing at once (Review Focus 3)', () => {
  test('the second save sees the conflict, can save anyway, and nothing is lost', async ({ page }, testInfo) => {
    const name = uniqueVendorName(testInfo, 'ספק התנגשות');
    const id = await createVendor(page, { name, address: 'רחוב המקור 1' });

    // Two pages in one context: both load version 1 of the vendor.
    const first = page;
    const second = await page.context().newPage();
    for (const editor of [first, second]) await openEdit(editor, id, name);

    await fillVendorForm(first, { address: 'רחוב הראשון 2' });
    await submitEdit(first);
    await first.waitForURL(/\/suppliers\/[^/]+\?saved=1/);
    expect(await readRevisions(id)).toHaveLength(2);

    await fillVendorForm(second, { address: 'רחוב השני 3' });
    await submitEdit(second);

    await expect(second.getByText('מישהו אחר שמר שינוי בזמן שערכת')).toBeVisible();
    await expect(second.getByText('השדות שלא שינית עודכנו לערכים השמורים עכשיו.', { exact: false })).toBeVisible();
    // What the second visitor typed is still in the field, marked with the value stored now.
    const address = second.getByLabel(LABELS.address, { exact: true });
    await expect(address).toHaveValue('רחוב השני 3');
    await expect(address).toHaveAccessibleDescription('שונה מהערך השמור: רחוב הראשון 2');
    await expect(second.locator('main')).toContainText('רחוב הראשון 2');

    await saveAnyway(second);
    await second.waitForURL(/\/suppliers\/[^/]+\?saved=1/);
    expect(vendorIdFromUrl(second.url())).toBe(id);

    await expect(contactDetails(second)).toContainText('רחוב השני 3');
    expect((await readRevisions(id)).map(({ address }) => address)).toEqual([
      'רחוב המקור 1', 'רחוב הראשון 2', 'רחוב השני 3',
    ]);
    await second.close();
  });
});

test.describe('vendors: "שמירה בכל זאת" keeps what the other visitor saved (FR-I1)', () => {
  test('A changes the phone, B changed only the address: the vendor ends with both', async ({ page }, testInfo) => {
    const name = uniqueVendorName(testInfo, 'ספק מיזוג');
    const id = await createVendor(page, { name, address: 'רחוב המקור 1', phone: '09-1234567' });

    const a = page;
    const b = await page.context().newPage();
    for (const editor of [a, b]) await openEdit(editor, id, name);

    await fillVendorForm(a, { phone: '053-1234567' });
    await submitEdit(a);
    await a.waitForURL(/\?saved=1/);

    await fillVendorForm(b, { address: 'רחוב של ב 5' });
    await submitEdit(b);
    await expect(b.getByText('מישהו אחר שמר שינוי בזמן שערכת')).toBeVisible();

    // B never touched the phone: it now shows A's, unmarked. B's address is kept and marked.
    const phone = b.getByLabel(LABELS.phone, { exact: true });
    await expect(phone).toHaveValue('053-1234567');
    await expect(phone).toHaveAccessibleDescription('לדוגמה 09-1234567 או 053-1234567');
    await expect(b.getByLabel(LABELS.address, { exact: true })).toHaveValue('רחוב של ב 5');
    await expect(b.getByLabel(LABELS.address, { exact: true })).toHaveAccessibleDescription(
      'שונה מהערך השמור: רחוב המקור 1',
    );

    await saveAnyway(b);
    await b.waitForURL(/\/suppliers\/[^/]+\?saved=1/);
    expect(vendorIdFromUrl(b.url())).toBe(id);

    const details = contactDetails(b);
    await expect(details).toContainText('רחוב של ב 5');
    await expect(details.getByRole('link', { name: '053-1234567' })).toBeVisible();
    expect((await readRevisions(id)).map(({ address, phone }) => [address, phone])).toEqual([
      ['רחוב המקור 1', '09-1234567'],
      ['רחוב המקור 1', '053-1234567'],
      ['רחוב של ב 5', '053-1234567'],
    ]);
    await b.close();
  });

  test('without JavaScript too: the merge is done on the server', async ({ browser, page }, testInfo) => {
    const name = uniqueVendorName(testInfo, 'ספק מיזוג ללא סקריפט');
    const id = await createVendor(page, { name, address: 'רחוב המקור 1', phone: '09-1234567' });

    const plainContext = await browser.newContext({
      javaScriptEnabled: false,
      baseURL: testInfo.project.use.baseURL ?? 'http://localhost:3100',
    });
    const plain = await plainContext.newPage();
    try {
      await openEdit(plain, id, name);

      await openEdit(page, id, name);
      await fillVendorForm(page, { phone: '053-1234567' });
      await submitEdit(page);
      await page.waitForURL(/\?saved=1/);

      await fillVendorForm(plain, { address: 'רחוב של ב 5' });
      await submitEdit(plain);
      await expect(plain.getByText('מישהו אחר שמר שינוי בזמן שערכת')).toBeVisible();
      await expect(plain.getByLabel(LABELS.phone, { exact: true })).toHaveValue('053-1234567');
      await expect(plain.getByLabel(LABELS.address, { exact: true })).toHaveValue('רחוב של ב 5');

      await saveAnyway(plain);
      await plain.waitForURL(/\/suppliers\/[^/]+\?saved=1/);
      const details = contactDetails(plain);
      await expect(details).toContainText('רחוב של ב 5');
      await expect(details.getByRole('link', { name: '053-1234567' })).toBeVisible();
    } finally {
      await plainContext.close();
    }
  });
});

test.describe('vendors: the version a visitor started from survives a rejected save', () => {
  test('conflict, then an invalid phone, then a fix: saves without a second conflict', async ({ page }, testInfo) => {
    const name = uniqueVendorName(testInfo, 'ספק גרסה');
    const id = await createVendor(page, { name, address: 'רחוב המקור 1' });

    const first = page;
    const second = await page.context().newPage();
    for (const editor of [first, second]) await openEdit(editor, id, name);

    await fillVendorForm(first, { address: 'רחוב הראשון 2' });
    await submitEdit(first);
    await first.waitForURL(/\?saved=1/);

    await fillVendorForm(second, { address: 'רחוב השני 3' });
    await submitEdit(second);
    await expect(second.getByText('מישהו אחר שמר שינוי בזמן שערכת')).toBeVisible();

    // "שמירה בכל זאת" with a bad phone is rejected; the form must keep the version it just learned.
    await fillVendorForm(second, { phone: '12345' });
    await saveAnyway(second);
    await expect(second.getByText('מספר הטלפון לא תקין')).toBeVisible();

    await fillVendorForm(second, { phone: '09-1234567' });
    await submitEdit(second);
    await second.waitForURL(/\/suppliers\/[^/]+\?saved=1/);
    expect((await readRevisions(id)).map(({ address }) => address)).toEqual([
      'רחוב המקור 1', 'רחוב הראשון 2', 'רחוב השני 3',
    ]);
    await second.close();
  });

  test('without JavaScript: an invalid save keeps the old version, so a later save still conflicts', async ({ browser, page }, testInfo) => {
    const name = uniqueVendorName(testInfo, 'ספק ללא סקריפט');
    const id = await createVendor(page, { name, address: 'רחוב המקור 1' });

    const plainContext = await browser.newContext({
      javaScriptEnabled: false,
      baseURL: testInfo.project.use.baseURL ?? 'http://localhost:3100',
    });
    const plain = await plainContext.newPage();
    try {
      await openEdit(plain, id, name);

      // Someone else saves version 2 meanwhile.
      await openEdit(page, id, name);
      await fillVendorForm(page, { address: 'רחוב של מישהו אחר 9' });
      await submitEdit(page);
      await page.waitForURL(/\?saved=1/);

      await fillVendorForm(plain, { address: 'רחוב שלי 4', phone: '12345' });
      await submitEdit(plain);
      await expect(plain.getByText('מספר הטלפון לא תקין')).toBeVisible();

      await fillVendorForm(plain, { phone: '09-1234567' });
      await submitEdit(plain);
      await expect(plain.getByText('מישהו אחר שמר שינוי בזמן שערכת')).toBeVisible();
      await expect(plain.locator('main')).toContainText('רחוב של מישהו אחר 9');
      await expect(plain.getByLabel(LABELS.address, { exact: true })).toHaveValue('רחוב שלי 4');
    } finally {
      await plainContext.close();
    }
  });
});

test.describe('vendors: addresses that name nothing are in Hebrew', () => {
  test('an unknown vendor shows the Hebrew vendor not-found page, with its own title', async ({ page }) => {
    for (const path of ['/suppliers/00000000-0000-4000-8000-000000000000', '/suppliers/00000000-0000-4000-8000-000000000000/edit']) {
      const response = await page.goto(path);
      expect(response?.status()).toBe(404);
      await expect(page.getByRole('heading', { level: 1, name: 'הספק לא נמצא' })).toBeVisible();
      await expect(page.getByRole('link', { name: 'לרשימת הספקים' })).toHaveAttribute('href', '/suppliers');
      await expect(page).toHaveTitle('הספק לא נמצא · ועד ההורים');
    }
  });

  test('an unknown address shows the Hebrew not-found page', async ({ page }) => {
    const response = await page.goto('/no-such-page');
    expect(response?.status()).toBe(404);
    await expect(page.getByRole('heading', { level: 1, name: 'הדף לא נמצא' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'לדף הבית', exact: true })).toHaveAttribute('href', '/');
    await expect(page).toHaveTitle('הדף לא נמצא · ועד ההורים');
  });
});

test.describe('vendors: the form never offers the visitor’s own details', () => {
  test('name, address, phone and the editor name turn autofill off', async ({ page }) => {
    await page.goto('/suppliers/new');
    for (const field of ['name', 'address', 'phone', 'editorName']) {
      await expect(page.locator(`[name="${field}"]`)).toHaveAttribute('autocomplete', 'off');
    }
    await expect(page.locator('[name="phone"]')).toHaveAttribute('type', 'tel');
    await expect(page.locator('[name="phone"]')).toHaveAttribute('dir', 'ltr');
  });
});

test.describe('vendors: a new type is asked about before it is created (D-042)', () => {
  test('asks, then creates the type with the vendor', async ({ page }, testInfo) => {
    const name = uniqueVendorName(testInfo, 'ספק עם סוג');
    const type = `סוג ${testInfo.project.name} ${testInfo.retry}`.slice(0, 40);
    await page.goto('/suppliers/new');
    await fillVendorForm(page, { name });
    await page.locator('summary').click();
    await page.getByLabel('שם הסוג החדש').fill(type);
    await submitNew(page);
    const question = page.getByRole('alertdialog', { name: 'בטוחים שהסוג לא קיים?' });
    await expect(question).toBeVisible();
    await question.getByRole('button', { name: 'כן, זה סוג חדש' }).click();
    await page.waitForURL(/saved=1/);
    await page.locator('main').getByRole('link', { name: type, exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: type })).toBeVisible();
    await expect(page.getByRole('link', { name, exact: true })).toBeVisible();
  });

  test('keeps the saved type until a visitor replaces it with an existing type', async ({ page }, testInfo) => {
    const name = uniqueVendorName(testInfo, 'ספק להחלפת סוג');
    const originalType = 'סוג בדיקה ראשון';
    const replacementType = 'סוג בדיקה שני';
    const proposedType = 'סוג ניסיוני שלא נשמר';
    const id = await createVendor(page, { name });
    const originalPath = await page.getByRole('link', { name: originalType, exact: true }).getAttribute('href');
    expect(originalPath).toMatch(/^\/suppliers\/types\//);

    await openEdit(page, id, name);
    await tickType(page, originalType);
    await submitEdit(page);
    await expect(page.getByText('צריך לבחור לפחות סוג אחד', { exact: true })).toBeVisible();
    expect(await readRevisions(id)).toHaveLength(1);

    await page.getByText('סוג שלא ברשימה', { exact: true }).click();
    const newType = page.getByLabel('שם הסוג החדש');
    await newType.fill(proposedType);
    await submitEdit(page);
    const question = page.getByRole('alertdialog', { name: 'בטוחים שהסוג לא קיים?' });
    await question.getByRole('button', { name: 'חזרה לטופס', exact: true }).click();
    await expect(question).toHaveCount(0);
    await expect(newType).toHaveValue(proposedType);
    expect(await readRevisions(id)).toHaveLength(1);

    await submitEdit(page);
    await question.getByRole('button', { name: replacementType }).click();
    await expect(question).toHaveCount(0);
    await expect(page.getByRole('checkbox', { name: replacementType, exact: true })).toBeChecked();
    await expect(newType).toHaveValue('');
    expect(await readRevisions(id)).toHaveLength(1);

    await submitEdit(page);
    await page.waitForURL(/\?saved=1$/);
    await page.reload();
    await expect(page.getByRole('link', { name: originalType, exact: true })).toHaveCount(0);
    await page.getByRole('link', { name: replacementType, exact: true }).click();
    await expect(page.getByRole('link', { name, exact: true })).toBeVisible();

    await page.goto(`${originalPath}?q=${encodeURIComponent(name)}`);
    await expect(page.getByRole('status')).toContainText('לא נמצא ספק');
    await expect(page.getByRole('link', { name, exact: true })).toHaveCount(0);
    await openEdit(page, id, name);
    await expect(page.getByRole('checkbox', { name: proposedType, exact: true })).toHaveCount(0);
    expect(await readRevisions(id)).toHaveLength(2);
  });
});
