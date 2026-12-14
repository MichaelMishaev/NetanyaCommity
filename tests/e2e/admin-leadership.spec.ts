import { createHash } from 'node:crypto';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { e2eSeedData, MEMBERS } from './fixtures/seed-data';
import { expectNoHorizontalOverflow } from './helpers';
import { resetAndSeed } from './setup-db';

/** The synthetic password whose hash playwright.config.ts gives the server (as in admin.spec.ts). */
const PASSWORD = 'e2e-synthetic-password-1';
const TITLE = 'הנהגת ההורים העירונית';
const LIST_URL = /\/admin\/leadership([?#].*)?$/;
const LOGIN_URL = /\/admin\/login$/;
const NEW_MEMBER = { fullName: 'שירה חדשה לבדיקה', positionTitle: 'מזכירה לדוגמה' };
const SEEDED = MEMBERS.map((member) => member.fullName);
const [FIRST, SECOND, THIRD] = MEMBERS;
const END_SUMMARY = 'המשך לסיום הכהונה';
const END_CONFIRM = 'אישור סיום הכהונה';
const RESTORE_SUMMARY = 'החזרה';
const RESTORE_HINT = 'רק לתיקון סיום שנרשם בטעות: תאריך הסיום יימחק.';
const YEAR_START = e2eSeedData.academicYear.startsOn;

/** One server allows 5 sign-ins per address, so each test, project and retry has its own. */
function callerHeaders(testInfo: TestInfo): Record<string, string> {
  const seed = `${testInfo.project.name}:${testInfo.testId}:${testInfo.retry}:${testInfo.repeatEachIndex}`;
  const [a = 0, b = 0, c = 0] = createHash('sha256').update(seed).digest();
  return { 'X-Forwarded-For': `10.${a}.${b}.${c}` };
}

test.use({ serviceWorkers: 'block' });

// Each test starts from the seed, and later specs read the seeded members.
test.beforeEach(async ({ context }, testInfo) => {
  await context.setExtraHTTPHeaders(callerHeaders(testInfo));
  await resetAndSeed();
});

test.afterAll(async () => {
  await resetAndSeed();
});

async function signIn(page: Page): Promise<void> {
  await page.goto('/admin/login');
  await page.getByLabel('סיסמה', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'כניסה', exact: true }).click();
  await expect(page).toHaveURL(/\/admin$/);
}

async function openList(page: Page): Promise<void> {
  await signIn(page);
  await page.goto('/admin/leadership');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(TITLE);
}

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const field = (page: Page, label: string) => page.getByLabel(label, { exact: true });
const editLink = (page: Page, name: string) => page.getByRole('link', { name: `עריכת ${name}`, exact: true });

/** The admin's active members, read from their edit links, in order. */
async function expectAdminOrder(page: Page, names: string[]): Promise<void> {
  const links = page.getByRole('link', { name: /^עריכת / });
  await expect(links).toHaveCount(names.length);
  for (const [index, name] of names.entries()) await expect(links.nth(index)).toHaveAccessibleName(`עריכת ${name}`);
}

async function expectHomeOrder(page: Page, names: string[]): Promise<void> {
  await page.goto('/');
  const rows = page.locator('#leadership').getByRole('listitem');
  await expect(rows).toHaveCount(names.length);
  await expect(rows).toContainText(names);
}

const summary = (page: Page, text: string) => page.locator('summary').filter({ hasText: new RegExp(`^\\s*${text}\\s*$`) });
const restoreConfirm = (name: string) => `אישור החזרת ${name}`;
const endSentence = (name: string) => `הכהונה של ${name} תסתיים, והשם יוסר מדף הבית.`;

/** Opens the <details> that hides `confirm`, unless it is open already. */
async function reveal(page: Page, summaryText: string, confirm: string): Promise<void> {
  if (!(await button(page, confirm).isVisible())) await summary(page, summaryText).click();
  await expect(button(page, confirm)).toBeVisible();
}

async function expectTall(page: Page, names: string[]): Promise<void> {
  for (const name of names) {
    const target = page.getByRole('button', { name, exact: true }).or(page.getByRole('link', { name, exact: true }));
    const box = await target.boundingBox();
    expect(box?.height ?? 0, name).toBeGreaterThanOrEqual(44);
  }
}

function todayInIsraelNow(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date());
}

test.describe('leadership editing without a session', () => {
  test('both pages lead to the login', async ({ page }) => {
    for (const path of ['/admin/leadership', '/admin/leadership/30000000-0000-4000-8000-000000000099']) {
      await page.goto(path);
      await expect(page).toHaveURL(LOGIN_URL);
      await expect(button(page, 'הוספה')).toHaveCount(0);
      await expect(button(page, 'שמירה')).toHaveCount(0);
    }
  });
});

test.describe('the signed-in admin edits the leadership', () => {
  test.skip(({ browserName }) => browserName === 'webkit', 'WebKit refuses a Secure cookie on http://localhost');

  test('/admin links to the list, which shows the members in order', async ({ page }) => {
    await signIn(page);
    await expect(page.getByText('מה תרצו לעדכן?')).toBeVisible();
    const entry = page.getByRole('link', { name: TITLE, exact: true });
    await expect(entry).toHaveAccessibleDescription('חברי ההנהגה, התפקידים והסדר');
    await entry.click();
    await expect(page).toHaveURL(LIST_URL);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(TITLE);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expectAdminOrder(page, SEEDED);
    for (const member of MEMBERS) await expect(page.locator('main')).toContainText(member.positionTitle);
    await expect(button(page, `העלאת ${FIRST.fullName}`)).toBeDisabled();
    await expect(button(page, `הורדת ${THIRD.fullName}`)).toBeDisabled();
    await expect(button(page, `הורדת ${FIRST.fullName}`)).toBeEnabled();
    await expect(page.getByText('חברים לשעבר')).toHaveCount(0);
    await expectTall(page, [`העלאת ${SECOND.fullName}`, `הורדת ${SECOND.fullName}`, `עריכת ${SECOND.fullName}`, 'הוספה']);
    await expectNoHorizontalOverflow(page);
  });

  test('adds a member, last in order, and the home shows it', async ({ page }) => {
    await openList(page);
    await field(page, 'שם מלא').fill(NEW_MEMBER.fullName);
    await field(page, 'תפקיד').fill(NEW_MEMBER.positionTitle);
    await button(page, 'הוספה').click();
    await expect(page).toHaveURL(LIST_URL);
    await expectAdminOrder(page, [...SEEDED, NEW_MEMBER.fullName]);
    await expectHomeOrder(page, [...SEEDED, NEW_MEMBER.fullName]);
  });

  test('a name of only invisible characters is refused under its field, and typed values stay', async ({ page }) => {
    await openList(page);
    await field(page, 'שם מלא').fill('‏​');
    await field(page, 'תפקיד').fill(NEW_MEMBER.positionTitle);
    await button(page, 'הוספה').click();
    await expect(page.getByText('צריך למלא את השדה.')).toBeVisible();
    await expect(field(page, 'תפקיד')).toHaveValue(NEW_MEMBER.positionTitle);
    await expectAdminOrder(page, SEEDED);
    await expectNoHorizontalOverflow(page);
  });

  test('edits a name and position', async ({ page }) => {
    await openList(page);
    await editLink(page, SECOND.fullName).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('עריכת חבר');
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    await expect(page.getByText('לתיקון שגיאה. להחלפת חבר: מסיימים את הכהונה ומוסיפים חבר חדש.')).toBeVisible();
    await expect(field(page, 'שם מלא')).toHaveValue(SECOND.fullName);
    await expect(field(page, 'תפקיד')).toHaveValue(SECOND.positionTitle);
    await expect(field(page, 'תאריך סיום')).toHaveAttribute('type', 'date');
    await expect(field(page, 'תאריך סיום')).toHaveValue(todayInIsraelNow());
    await expectTall(page, ['שמירה']);
    expect((await summary(page, END_SUMMARY).boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    // An unknown start: the floor is the year's first day, once that day has come.
    const date = field(page, 'תאריך סיום');
    if (YEAR_START <= todayInIsraelNow()) await expect(date).toHaveAttribute('min', YEAR_START);
    else expect(await date.getAttribute('min')).toBeNull();
    await expectNoHorizontalOverflow(page);

    await field(page, 'שם מלא').fill(NEW_MEMBER.fullName);
    await field(page, 'תפקיד').fill(NEW_MEMBER.positionTitle);
    await button(page, 'שמירה').click();
    await expect(page).toHaveURL(LIST_URL);
    const names = [FIRST.fullName, NEW_MEMBER.fullName, THIRD.fullName];
    await expectAdminOrder(page, names);
    await expectHomeOrder(page, names);
    const publicMember = page.locator('#leadership').getByRole('listitem').filter({ hasText: NEW_MEMBER.fullName });
    await expect(publicMember.getByText(NEW_MEMBER.positionTitle, { exact: true })).toBeVisible();
    await expect(publicMember.getByText(SECOND.positionTitle, { exact: true })).toHaveCount(0);
  });

  test('changes the order, and the home follows', async ({ page }) => {
    await openList(page);
    await button(page, `הורדת ${FIRST.fullName}`).click();
    const lowered = [SECOND.fullName, FIRST.fullName, THIRD.fullName];
    await expectAdminOrder(page, lowered);
    await button(page, `העלאת ${THIRD.fullName}`).click();
    const names = [SECOND.fullName, THIRD.fullName, FIRST.fullName];
    await expectAdminOrder(page, names);
    await expectHomeOrder(page, names);
  });

  test('ends a membership and restores it, each behind a confirmation', async ({ page }) => {
    await openList(page);
    await editLink(page, FIRST.fullName).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('עריכת חבר');
    const editUrl = page.url();
    await expect(button(page, END_CONFIRM)).toBeHidden();
    await expect(page.getByText(endSentence(FIRST.fullName))).toBeHidden();
    // The confirmation is the only button that ends.
    await expect(page.locator('main button').filter({ hasText: 'סיום' })).toHaveCount(1);

    // Opening alone changes nothing.
    await summary(page, END_SUMMARY).click();
    await expect(page.getByText(endSentence(FIRST.fullName))).toBeVisible();
    await expect(button(page, END_CONFIRM)).toBeVisible();
    await expectTall(page, [END_CONFIRM]);
    await expectNoHorizontalOverflow(page);
    await expectHomeOrder(page, SEEDED);

    await page.goto(editUrl);
    await reveal(page, END_SUMMARY, END_CONFIRM);
    await button(page, END_CONFIRM).click();
    await expect(page).toHaveURL(LIST_URL);
    await expectAdminOrder(page, [SECOND.fullName, THIRD.fullName]);
    await expect(page.getByText('חברים לשעבר')).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await expectHomeOrder(page, [SECOND.fullName, THIRD.fullName]);

    // A former member has no edit page.
    await page.goto(editUrl);
    await expect(button(page, 'שמירה')).toHaveCount(0);
    await expect(summary(page, END_SUMMARY)).toHaveCount(0);

    await page.goto('/admin/leadership');
    const confirm = restoreConfirm(FIRST.fullName);
    await expect(button(page, confirm)).toBeHidden();
    await expect(page.getByText(RESTORE_HINT)).toBeHidden();
    expect((await summary(page, RESTORE_SUMMARY).boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);

    // Opening alone changes nothing.
    await summary(page, RESTORE_SUMMARY).click();
    await expect(page.getByText(RESTORE_HINT)).toBeVisible();
    await expectTall(page, [confirm]);
    await expectNoHorizontalOverflow(page);
    await expectHomeOrder(page, [SECOND.fullName, THIRD.fullName]);

    await page.goto('/admin/leadership');
    await reveal(page, RESTORE_SUMMARY, confirm);
    await button(page, confirm).click();
    const names = [SECOND.fullName, THIRD.fullName, FIRST.fullName];
    await expectAdminOrder(page, names);
    await expect(page.getByText('חברים לשעבר')).toHaveCount(0);
    await expectHomeOrder(page, names);
  });

  test('an end date in the future or before the floor is refused by the server', async ({ page }) => {
    await openList(page);
    await editLink(page, FIRST.fullName).click();
    const date = field(page, 'תאריך סיום');
    const refused = [['2099-01-01', 'התאריך לא יכול להיות בעתיד.']];
    if (YEAR_START <= todayInIsraelNow()) refused.push(['2020-01-01', 'התאריך קודם לתחילת הכהונה.']);
    for (const [value = '', message = ''] of refused) {
      // A browser limit is not the rule: take it away and let the server answer.
      await date.evaluate((input) => {
        input.removeAttribute('min');
        input.removeAttribute('max');
      });
      await date.fill(value);
      await reveal(page, END_SUMMARY, END_CONFIRM);
      await button(page, END_CONFIRM).click();
      await expect(page.getByText(message)).toBeVisible();
      await expect(date).toHaveValue(value);
      await expectNoHorizontalOverflow(page);
    }
    await expectHomeOrder(page, SEEDED);
  });

  test('an unknown or malformed id shows no form', async ({ page }) => {
    await signIn(page);
    for (const id of ['30000000-0000-4000-8000-000000000099', 'not-a-uuid']) {
      const response = await page.goto(`/admin/leadership/${id}`);
      expect(response?.status()).toBeLessThan(500);
      await expect(button(page, 'שמירה')).toHaveCount(0);
      await expect(summary(page, END_SUMMARY)).toHaveCount(0);
    }
  });

  test('a form sent after the session is gone changes nothing', async ({ page, context }) => {
    await openList(page);
    await field(page, 'שם מלא').fill(NEW_MEMBER.fullName);
    await field(page, 'תפקיד').fill(NEW_MEMBER.positionTitle);
    await context.clearCookies();
    await button(page, 'הוספה').click();
    await expect(page).toHaveURL(LOGIN_URL);
    await expectHomeOrder(page, SEEDED);
  });

  test('works with JavaScript off', async ({ browser }, testInfo) => {
    const context = await browser.newContext({
      javaScriptEnabled: false,
      serviceWorkers: 'block',
      extraHTTPHeaders: callerHeaders(testInfo),
      baseURL: testInfo.project.use.baseURL ?? 'http://localhost:3100',
      viewport: testInfo.project.use.viewport ?? null,
    });
    const page = await context.newPage();
    try {
      await openList(page);
      await field(page, 'שם מלא').fill(NEW_MEMBER.fullName);
      await field(page, 'תפקיד').fill(NEW_MEMBER.positionTitle);
      await button(page, 'הוספה').click();
      await expect(page).toHaveURL(LIST_URL);
      await expectAdminOrder(page, [...SEEDED, NEW_MEMBER.fullName]);
      await button(page, `העלאת ${NEW_MEMBER.fullName}`).click();
      await expectAdminOrder(page, [FIRST.fullName, SECOND.fullName, NEW_MEMBER.fullName, THIRD.fullName]);

      await editLink(page, FIRST.fullName).click();
      await reveal(page, END_SUMMARY, END_CONFIRM);
      await button(page, END_CONFIRM).click();
      await expect(page).toHaveURL(LIST_URL);
      await expectAdminOrder(page, [SECOND.fullName, NEW_MEMBER.fullName, THIRD.fullName]);
      await reveal(page, RESTORE_SUMMARY, restoreConfirm(FIRST.fullName));
      await button(page, restoreConfirm(FIRST.fullName)).click();
      await expectAdminOrder(page, [SECOND.fullName, NEW_MEMBER.fullName, THIRD.fullName, FIRST.fullName]);
    } finally {
      await context.close();
    }
  });
});
