import { createHash } from 'node:crypto';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { expectNoHorizontalOverflow } from './helpers';
import { resetAndSeed } from './setup-db';

/** The synthetic password whose hash playwright.config.ts gives the server (as in admin.spec.ts). */
const PASSWORD = 'e2e-synthetic-password-1';
const TITLE = 'בתי ספר ונציגים';
const LIST_URL = /\/admin\/schools([?#].*)?$/;
const SCHOOL_URL = /\/admin\/schools\/[0-9a-f-]{36}([?#].*)?$/;
const LOGIN_URL = /\/admin\/login$/;
const UNKNOWN = '30000000-0000-4000-8000-000000000099';
const SCHOOL = 'בית ספר אלון לבדיקה';
const RENAMED = 'בית ספר ברוש לבדיקה';
const CHAIR = 'שירה חדשה לבדיקה';
const NEXT = 'גלית מחליפה לבדיקה';
const POSITION = 'יו״ר ועד ההורים';
const NO_CHAIR_HOME = 'עדיין לא עודכן יו״ר';
const chairLine = (name: string, position: string = POSITION) => `${position}: ${name}`;
const CORRECTION_HINT = 'לתיקון טעות בלבד. ליו״ר חדש: ״החלפת יו״ר״.';
const PAUSE = 'השהיית ההדגשה';

/** One server allows 5 sign-ins per address, so each test, project and retry has its own. */
function callerHeaders(testInfo: TestInfo): Record<string, string> {
  const seed = `${testInfo.project.name}:${testInfo.testId}:${testInfo.retry}:${testInfo.repeatEachIndex}`;
  const [a = 0, b = 0, c = 0] = createHash('sha256').update(seed).digest();
  return { 'X-Forwarded-For': `10.${a}.${b}.${c}` };
}

test.use({ serviceWorkers: 'block' });

// The seed has no schools. Each test starts from it, and later specs expect it.
test.beforeEach(async ({ context }, testInfo) => {
  await context.setExtraHTTPHeaders(callerHeaders(testInfo));
  await resetAndSeed();
});

test.afterAll(async () => {
  await resetAndSeed();
});

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const field = (page: Page, label: string) => page.getByLabel(label, { exact: true });
const newSchoolName = (page: Page) => field(page, 'שם בית הספר — שורה 1');
const heading = (page: Page) => page.getByRole('heading', { level: 1 });
const summary = (page: Page, text: string) => page.locator('summary').filter({ hasText: new RegExp(`^\\s*${text}\\s*$`) });

function todayInIsraelNow(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date());
}

const dotted = (iso: string) => iso.split('-').reverse().join('.');

function dayBefore(iso: string): string {
  return new Date(Date.parse(`${iso}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
}

async function signIn(page: Page): Promise<void> {
  await page.goto('/admin/login');
  await field(page, 'סיסמה').fill(PASSWORD);
  await button(page, 'כניסה').click();
  await expect(page).toHaveURL(/\/admin$/);
}

async function openList(page: Page): Promise<void> {
  await signIn(page);
  await page.goto('/admin/schools');
  await expect(heading(page)).toHaveText(TITLE);
}

/** Adds a school from the list and returns its page's URL. */
async function addSchool(page: Page, name: string): Promise<string> {
  await page.goto('/admin/schools');
  await newSchoolName(page).fill(name);
  await button(page, 'שמירת בתי הספר').click();
  await expect(page).toHaveURL(/\/admin$/);
  await page.getByRole('link', { name: TITLE, exact: true }).click();
  await page.getByRole('link', { name, exact: true }).click();
  await expect(page).toHaveURL(SCHOOL_URL);
  await expect(heading(page)).toHaveText(name);
  return page.url();
}

async function addChair(page: Page, name: string): Promise<void> {
  const schoolPage = page.url();
  await field(page, 'שם מלא').fill(name);
  await button(page, 'הוספת יו״ר').click();
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto(schoolPage);
  await expect(button(page, 'שמירה')).toBeVisible();
  await expect(field(page, 'שם מלא')).toHaveValue(name);
}

/** Opens the <details> that hides `confirm`, unless it is open already. */
async function reveal(page: Page, summaryText: string, confirm: string): Promise<void> {
  if (!(await button(page, confirm).isVisible())) await summary(page, summaryText).click();
  await expect(button(page, confirm)).toBeVisible();
}

async function replaceChair(page: Page, name: string): Promise<void> {
  await reveal(page, 'החלפת יו״ר', 'אישור ההחלפה');
  await field(page, 'שם היו״ר החדש').fill(name);
  await button(page, 'אישור ההחלפה').click();
  await expect(field(page, 'שם מלא')).toHaveValue(name);
}

/** The home page's schools section: one row per school, in order, each with its chairperson line. */
async function expectHomeSchools(page: Page, schools: [school: string, line: string][]): Promise<void> {
  await page.goto('/');
  const section = page.locator('#schools');
  await expect(section).toHaveCount(1);
  await expect(section.getByRole('heading', { name: new RegExp(`^${TITLE}`) })).toBeVisible();
  const rows = section.getByRole('listitem');
  await expect(rows).toHaveCount(schools.length);
  for (const [index, [school, line]] of schools.entries()) {
    await expect(rows.nth(index)).toContainText(school);
    await expect(rows.nth(index)).toContainText(line);
  }
  // The "coming soon" card keeps its other two rows only.
  await expect(page.locator('#soon').getByRole('listitem')).toHaveCount(2);
  await expect(page.locator('#soon #schools')).toHaveCount(0);
}

async function expectHomeWithoutSchools(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.locator('#soon').getByRole('listitem')).toHaveCount(3);
  await expect(page.locator('#soon #schools')).toHaveCount(1);
  await expect(page.locator('#schools')).toHaveCount(1);
}

async function expectTall(page: Page, names: string[]): Promise<void> {
  for (const name of names) {
    const target = page.getByRole('button', { name, exact: true }).or(page.getByRole('link', { name, exact: true }));
    const box = await target.boundingBox();
    expect(box?.height ?? 0, name).toBeGreaterThanOrEqual(44);
  }
}

async function expectTallSummary(page: Page, text: string): Promise<void> {
  expect((await summary(page, text).boundingBox())?.height ?? 0, text).toBeGreaterThanOrEqual(44);
}

async function expectUniqueIds(page: Page): Promise<void> {
  const repeated = await page.evaluate(() => {
    const ids = [...document.querySelectorAll('[id]')].map((element) => element.id);
    return ids.filter((id, index) => ids.indexOf(id) !== index);
  });
  expect(repeated).toEqual([]);
}

test.describe('schools without a session', () => {
  test('both pages lead to the login', async ({ page }) => {
    for (const path of ['/admin/schools', '/admin/schools/representatives', `/admin/schools/${UNKNOWN}`]) {
      await page.goto(path);
      await expect(page).toHaveURL(LOGIN_URL);
      await expect(button(page, 'שמירת בתי הספר')).toHaveCount(0);
      await expect(button(page, 'שמירת השם')).toHaveCount(0);
    }
  });

  test('with no schools the home page is as before', async ({ page }) => {
    await expectHomeWithoutSchools(page);
  });
});

test.describe('the signed-in admin keeps the schools', () => {
  test.skip(({ browserName }) => browserName === 'webkit', 'WebKit refuses a Secure cookie on http://localhost');

  test('adds new schools with default and custom representative roles in one save', async ({ page }) => {
    await openList(page);
    const table = page.getByRole('table', { name: 'הוספת בתי ספר' });
    const review = page.getByRole('dialog', { name: 'אישור הוספת בתי הספר' });
    await expect(table.getByRole('textbox', { name: /שם בית הספר/ })).toHaveCount(1);
    await button(page, 'הוספת שורה').click();
    const names = table.getByRole('textbox', { name: /שם בית הספר/ });
    const representatives = table.getByRole('textbox', { name: /שם הנציג/ });
    const roles = table.getByRole('textbox', { name: /תפקיד/ });
    const layout = await table.evaluate((element) => {
      const frame = element.parentElement?.getBoundingClientRect();
      const fields = [...element.querySelectorAll('input')].map((input) => input.getBoundingClientRect());
      return {
        fieldsFit: frame !== undefined && fields.every(({ left, right }) => left >= frame.left && right <= frame.right),
        firstRowStacks: fields.slice(0, 3).every(({ top }, index) => index === 0 || top > (fields[index - 1]?.top ?? top)),
      };
    });
    expect(layout).toEqual({ fieldsFit: true, firstRowStacks: true });
    await names.nth(0).fill(SCHOOL);
    await representatives.nth(0).fill(CHAIR);
    await names.nth(1).fill(SCHOOL);
    await representatives.nth(1).fill(NEXT);
    await roles.nth(1).fill('גזברית');
    await button(page, 'שמירת בתי הספר').click();
    await expect(review.getByText('גזברית', { exact: false })).toBeVisible();
    await review.getByRole('button', { name: 'אישור ושמירה' }).click();
    await expect(page.locator('main').getByRole('alert')).toContainText('שורה 2');
    await expect(representatives.nth(0)).toHaveValue(CHAIR);
    await expect(roles.nth(1)).toHaveValue('גזברית');
    await expect(page.getByText('אין עדיין בתי ספר.')).toBeVisible();
    await expectNoHorizontalOverflow(page);

    await names.nth(1).fill(RENAMED);
    await button(page, 'הוספת שורה').click();
    await names.nth(2).fill('בית ספר ללא נציג לבדיקה');
    await button(page, 'שמירת בתי הספר').click();
    await expect(review.getByText('בית ספר ללא נציג לבדיקה', { exact: true })).toBeVisible();
    await review.getByRole('button', { name: 'חזרה לעריכה' }).click();
    await expect(review).toBeHidden();
    await expect(names.nth(2)).toHaveValue('בית ספר ללא נציג לבדיקה');
    await expect(page.getByText('אין עדיין בתי ספר.')).toBeVisible();
    await button(page, 'שמירת בתי הספר').click();
    await review.getByRole('button', { name: 'אישור ושמירה' }).click();
    await expect(page).toHaveURL(/\/admin$/);
    await page.getByRole('link', { name: TITLE, exact: true }).click();
    for (const name of [SCHOOL, RENAMED, 'בית ספר ללא נציג לבדיקה']) {
      await expect(page.getByRole('link', { name, exact: true })).toBeVisible();
    }
    await page.getByRole('link', { name: SCHOOL, exact: true }).click();
    await expect(field(page, 'שם מלא')).toHaveValue(CHAIR);
    await expect(field(page, 'תפקיד')).toHaveValue(POSITION);
    await page.goto('/admin/schools');
    await page.getByRole('link', { name: RENAMED, exact: true }).click();
    await expect(field(page, 'שם מלא')).toHaveValue(NEXT);
    await expect(field(page, 'תפקיד')).toHaveValue('גזברית');
  });

  test('adds representatives in one table save and returns to the dashboard', async ({ page }) => {
    await openList(page);
    const firstUrl = await addSchool(page, SCHOOL);
    const secondUrl = await addSchool(page, RENAMED);
    await page.goto('/admin/schools');
    await page.getByRole('link', { name: 'הוספת נציגי בתי ספר בטבלה' }).click();
    const table = page.getByRole('table', { name: 'הוספת נציגי בתי ספר בטבלה' });
    await expect(table).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await table.getByRole('combobox').nth(0).selectOption({ label: SCHOOL });
    await table.getByRole('textbox', { name: /שם מלא/ }).nth(0).fill(CHAIR);
    await table.getByRole('combobox').nth(1).selectOption({ label: RENAMED });
    await button(page, 'שמירת הנציגים').click();
    await expect(page.getByText('הזינו שם מלא.', { exact: true })).toBeVisible();
    await expect(table.getByRole('combobox').nth(0)).toHaveValue(new URL(firstUrl).pathname.split('/').at(-1) ?? '');
    await expect(table.getByRole('combobox').nth(1)).toHaveValue(new URL(secondUrl).pathname.split('/').at(-1) ?? '');
    await expect(table.getByRole('textbox', { name: /שם מלא/ }).nth(0)).toHaveValue(CHAIR);
    await table.getByRole('textbox', { name: /שם מלא/ }).nth(1).fill(NEXT);
    await button(page, 'הוספת שורה').click();
    await expect(table.getByRole('combobox')).toHaveCount(3);
    await button(page, 'שמירת הנציגים').click();
    await expect(page).toHaveURL(/\/admin$/);
    await page.goto(firstUrl);
    await expect(field(page, 'שם מלא')).toHaveValue(CHAIR);
    await page.goto(secondUrl);
    await expect(field(page, 'שם מלא')).toHaveValue(NEXT);
  });

  test('/admin links to the list, a school gets a chairperson, and the home shows both', async ({ page }) => {
    await signIn(page);
    await page.getByRole('link', { name: TITLE, exact: true }).click();
    await expect(page).toHaveURL(LIST_URL);
    await expect(heading(page)).toHaveText(TITLE);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.getByText('אין עדיין בתי ספר.')).toBeVisible();
    await expect(page.getByText('בארכיון')).toHaveCount(0);
    await expectTall(page, ['שמירת בתי הספר']);
    await expectNoHorizontalOverflow(page);

    const url = await addSchool(page, SCHOOL);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    await expect(field(page, 'שם בית הספר')).toHaveValue(SCHOOL);
    await expect(field(page, 'תפקיד')).toHaveValue(POSITION);
    await expect(page.getByText('יו״ר לשעבר')).toHaveCount(0);
    await expect(page.getByText(CORRECTION_HINT)).toHaveCount(0);
    await expectTall(page, ['שמירת השם', 'הוספת יו״ר']);
    await expectTallSummary(page, 'העברה לארכיון');
    await expectUniqueIds(page);
    await expectNoHorizontalOverflow(page);
    await expectHomeSchools(page, [[SCHOOL, NO_CHAIR_HOME]]);

    await page.goto('/admin/schools');
    await expect(page.getByRole('link', { name: SCHOOL, exact: true })).toBeVisible();
    await expect(page.locator('main')).toContainText('אין יו״ר');

    await page.goto(url);
    await addChair(page, CHAIR);
    await expect(page).toHaveURL(SCHOOL_URL);
    await expect(field(page, 'תפקיד')).toHaveValue(POSITION);
    await expect(button(page, 'הוספת יו״ר')).toHaveCount(0);
    await expect(page.getByText(CORRECTION_HINT)).toBeVisible();
    await expectTall(page, ['שמירה']);
    await expectTallSummary(page, 'החלפת יו״ר');
    await expectTallSummary(page, 'סיום כהונה');
    await expectUniqueIds(page);
    await expectNoHorizontalOverflow(page);
    await expectHomeSchools(page, [[SCHOOL, chairLine(CHAIR)]]);
    await expectNoHorizontalOverflow(page);

    await page.goto('/admin/schools');
    await expect(page.locator('main')).toContainText(CHAIR);
    // The chairperson stands beside the link, not in its name.
    await expect(page.getByRole('link', { name: SCHOOL, exact: true })).toHaveText(SCHOOL);
    await expectTall(page, [SCHOOL]);
    await expectNoHorizontalOverflow(page);
  });

  test('renames a school and corrects its chairperson', async ({ page }) => {
    await openList(page);
    const url = await addSchool(page, SCHOOL);
    await addChair(page, CHAIR);

    await field(page, 'שם בית הספר').fill(RENAMED);
    await button(page, 'שמירת השם').click();
    await expect(heading(page)).toHaveText(RENAMED);

    await page.goto(url);
    await field(page, 'שם מלא').fill(NEXT);
    await field(page, 'תפקיד').fill('יו״ר משותפת לבדיקה');
    // The page keeps its address, so wait for the answer before leaving it.
    await Promise.all([page.waitForResponse((response) => response.request().method() === 'POST'), button(page, 'שמירה').click()]);
    await expectHomeSchools(page, [[RENAMED, chairLine(NEXT, 'יו״ר משותפת לבדיקה')]]);
    // A correction is not a replacement.
    await page.goto(url);
    await expect(page.getByText('יו״ר לשעבר')).toHaveCount(0);
  });

  test('replaces the chairperson, then ends the term, each behind a confirmation', async ({ page }) => {
    await openList(page);
    const url = await addSchool(page, SCHOOL);
    await addChair(page, CHAIR);
    const today = todayInIsraelNow();

    await expect(button(page, 'אישור ההחלפה')).toBeHidden();
    await expect(button(page, 'אישור סיום הכהונה')).toBeHidden();
    await reveal(page, 'החלפת יו״ר', 'אישור ההחלפה');
    const replaceDate = field(page, 'תאריך ההחלפה');
    await expect(replaceDate).toHaveAttribute('type', 'date');
    await expect(replaceDate).toHaveValue(today);
    await expect(replaceDate).toHaveAttribute('max', today);
    await expect(field(page, 'תפקיד היו״ר החדש')).toHaveValue(POSITION);
    await expectTall(page, ['אישור ההחלפה']);
    await expectNoHorizontalOverflow(page);

    await replaceChair(page, NEXT);
    await expect(page.getByText('יו״ר לשעבר')).toBeVisible();
    await expect(page.locator('main')).toContainText(CHAIR);
    await expect(page.locator('main')).toContainText(`עד ${dotted(today)}`);
    await expectHomeSchools(page, [[SCHOOL, chairLine(NEXT)]]);

    await page.goto(url);
    await reveal(page, 'סיום כהונה', 'אישור סיום הכהונה');
    await expect(page.getByText(`הכהונה של ${NEXT} תסתיים.`)).toBeVisible();
    const endDate = field(page, 'תאריך סיום');
    await expect(endDate).toHaveValue(today);
    await expect(endDate).toHaveAttribute('max', today);
    // The replacement started today, so that is the floor.
    await expect(endDate).toHaveAttribute('min', today);
    await expectTall(page, ['אישור סיום הכהונה']);
    await expectNoHorizontalOverflow(page);
    await button(page, 'אישור סיום הכהונה').click();

    await expect(button(page, 'הוספת יו״ר')).toBeVisible();
    await expect(page.locator('main')).toContainText(CHAIR);
    await expect(page.locator('main')).toContainText(NEXT);
    await expectUniqueIds(page);
    await expectHomeSchools(page, [[SCHOOL, NO_CHAIR_HOME]]);
  });

  test('an end date in the future or before the term started is refused by the server', async ({ page }) => {
    await openList(page);
    await addSchool(page, SCHOOL);
    await addChair(page, CHAIR);
    // The replacement fixes the new term's start at today.
    await replaceChair(page, NEXT);

    for (const [value, message] of [
      ['2099-01-01', 'התאריך לא יכול להיות בעתיד.'],
      [dayBefore(todayInIsraelNow()), 'התאריך קודם לתחילת הכהונה.'],
    ] as const) {
      await reveal(page, 'סיום כהונה', 'אישור סיום הכהונה');
      const date = field(page, 'תאריך סיום');
      // A browser limit is not the rule: take it away and let the server answer.
      await date.evaluate((input) => {
        input.removeAttribute('min');
        input.removeAttribute('max');
      });
      await date.fill(value);
      await button(page, 'אישור סיום הכהונה').click();
      await expect(page.getByText(message)).toBeVisible();
      await expect(date).toHaveValue(value);
      await expectUniqueIds(page);
      await expectNoHorizontalOverflow(page);
    }
    await expectHomeSchools(page, [[SCHOOL, chairLine(NEXT)]]);
  });

  test('with an unknown start, the new term cannot be ended before the previous one ended', async ({ page }) => {
    await openList(page);
    const url = await addSchool(page, SCHOOL);
    await addChair(page, CHAIR);
    const today = todayInIsraelNow();
    await reveal(page, 'סיום כהונה', 'אישור סיום הכהונה');
    await button(page, 'אישור סיום הכהונה').click();
    await expect(button(page, 'הוספת יו״ר')).toBeVisible();
    await addChair(page, NEXT);

    for (const [open, confirm, label] of [
      ['סיום כהונה', 'אישור סיום הכהונה', 'תאריך סיום'],
      ['החלפת יו״ר', 'אישור ההחלפה', 'תאריך ההחלפה'],
    ] as const) {
      await page.goto(url);
      await reveal(page, open, confirm);
      if (confirm === 'אישור ההחלפה') await field(page, 'שם היו״ר החדש').fill('דנה שלישית לבדיקה');
      const date = field(page, label);
      // The previous term ended today, so that is the floor.
      await expect(date).toHaveAttribute('min', today);
      await date.evaluate((input) => {
        input.removeAttribute('min');
        input.removeAttribute('max');
      });
      await date.fill(dayBefore(today));
      await button(page, confirm).click();
      await expect(page.getByText('התאריך קודם לתחילת הכהונה.')).toBeVisible();
      await expect(date).toHaveValue(dayBefore(today));
    }
    await expectHomeSchools(page, [[SCHOOL, chairLine(NEXT)]]);
  });

  test('school representatives stay static with motion preference enabled', async ({ page }) => {
    await openList(page);
    for (const [school, chair] of [[SCHOOL, CHAIR], [RENAMED, NEXT]] as const) {
      await addSchool(page, school);
      await addChair(page, chair);
    }
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expectHomeSchools(page, [[SCHOOL, chairLine(CHAIR)], [RENAMED, chairLine(NEXT)]]);
    const section = page.locator('#schools');
    await section.scrollIntoViewIfNeeded();
    await expect(section.getByRole('button', { name: PAUSE })).toHaveCount(0);
    await expect(section.locator('[data-light], .rise-rows')).toHaveCount(0);
    expect(await section.evaluate((node) => node.getAnimations({ subtree: true }).length)).toBe(0);
    await expectNoHorizontalOverflow(page);
  });

  test('bad or duplicate names are refused under the field, and typed values stay', async ({ page }) => {
    await openList(page);
    await addSchool(page, 'ממ״ד לבדיקה');
    await page.goto('/admin/schools');
    for (const [value, message] of [
      ['‏​', 'הזינו לפחות שם אחד של בית ספר.'],
      ['ממ"ד  לבדיקה', 'בית ספר בשם הזה כבר קיים.'],
    ] as const) {
      await newSchoolName(page).fill(value);
      await button(page, 'שמירת בתי הספר').click();
      await expect(page.getByText(message)).toBeVisible();
      await expect(newSchoolName(page)).toHaveValue(value);
      await expect(page).toHaveURL(LIST_URL);
      await expectNoHorizontalOverflow(page);
    }
    await expect(page.getByRole('link', { name: /לבדיקה/ })).toHaveCount(1);
  });

  test('a second chairperson sent from a stale page is refused', async ({ page, context }) => {
    await openList(page);
    const url = await addSchool(page, SCHOOL);
    const stale = await context.newPage();
    await stale.goto(url);
    await field(stale, 'שם מלא').fill(NEXT);
    await addChair(page, CHAIR);

    await button(stale, 'הוספת יו״ר').click();
    await expect(stale.getByText('כבר רשום יו״ר לבית הספר.')).toBeVisible();
    await expectHomeSchools(page, [[SCHOOL, chairLine(CHAIR)]]);
    await stale.close();
  });

  test('a stale bulk assignment saves no rows and lets the admin retry the valid row', async ({ page, context }) => {
    await openList(page);
    await addSchool(page, SCHOOL);
    const secondUrl = await addSchool(page, RENAMED);
    const stale = await context.newPage();
    try {
      await stale.goto('/admin/schools/representatives');
      const firstSchool = field(stale, 'שם בית הספר — שורה 1');
      const secondSchool = field(stale, 'שם בית הספר — שורה 2');
      const firstName = field(stale, 'שם מלא — שורה 1');
      const secondName = field(stale, 'שם מלא — שורה 2');
      const refused = 'נציג מיושן לבדיקה';
      await firstSchool.selectOption({ label: SCHOOL });
      await firstName.fill(CHAIR);
      await secondSchool.selectOption({ label: RENAMED });
      await secondName.fill(refused);

      await page.goto(secondUrl);
      await addChair(page, NEXT);
      await button(stale, 'שמירת הנציגים').click();
      await expect(stale.locator('main').getByRole('alert')).toContainText('השורות טרם נשמרו.');
      await expect(secondSchool).toHaveAccessibleDescription('כבר רשום יו״ר לבית הספר.');
      await expect(firstName).toHaveValue(CHAIR);
      await expect(secondName).toHaveValue(refused);
      await expectHomeSchools(page, [[SCHOOL, NO_CHAIR_HOME], [RENAMED, chairLine(NEXT)]]);

      await secondSchool.selectOption('');
      await secondName.clear();
      await button(stale, 'שמירת הנציגים').click();
      await expect(stale).toHaveURL(/\/admin$/);
      await expectHomeSchools(page, [[SCHOOL, chairLine(CHAIR)], [RENAMED, chairLine(NEXT)]]);
      await expect(page.locator('#schools').getByText(refused, { exact: false })).toHaveCount(0);
    } finally {
      await stale.close();
    }
  });

  test('archives a school, keeps everything, and restores it', async ({ page }) => {
    await openList(page);
    const url = await addSchool(page, SCHOOL);
    await addChair(page, CHAIR);
    await replaceChair(page, NEXT);

    await expect(button(page, 'אישור ההעברה')).toBeHidden();
    await reveal(page, 'העברה לארכיון', 'אישור ההעברה');
    await expect(page.getByText('בית הספר יוסר מדף הבית. שום מידע לא נמחק.')).toBeVisible();
    await expectTall(page, ['אישור ההעברה']);
    await button(page, 'אישור ההעברה').click();

    await expect(page).toHaveURL(LIST_URL);
    await expect(page.getByText('בארכיון', { exact: true })).toBeVisible();
    await expect(page.getByText('אין עדיין בתי ספר.')).toHaveCount(0);
    await expectTall(page, [`החזרת ${SCHOOL}`]);
    await expectNoHorizontalOverflow(page);
    await expectHomeWithoutSchools(page);

    // An archived school's page offers the restore only.
    await page.goto(url);
    await expect(button(page, `החזרת ${SCHOOL}`)).toBeVisible();
    for (const name of ['שמירת השם', 'שמירה', 'הוספת יו״ר', 'אישור ההחלפה', 'אישור ההעברה']) {
      await expect(page.getByRole('button', { name, exact: true, includeHidden: true })).toHaveCount(0);
    }
    await button(page, `החזרת ${SCHOOL}`).click();
    await expect(page).toHaveURL(LIST_URL);
    await expectHomeSchools(page, [[SCHOOL, chairLine(NEXT)]]);
    await page.goto(url);
    await expect(field(page, 'שם מלא')).toHaveValue(NEXT);
    await expect(page.locator('#former-chairs').getByRole('listitem')).toHaveCount(1);
    await expect(page.locator('#former-chairs').getByRole('listitem')).toContainText(CHAIR);
  });

  test('an unknown or malformed id shows no form', async ({ page }) => {
    await signIn(page);
    for (const id of [UNKNOWN, 'not-a-uuid']) {
      const response = await page.goto(`/admin/schools/${id}`);
      expect(response?.status()).toBeLessThan(500);
      await expect(button(page, 'שמירת השם')).toHaveCount(0);
      await expect(summary(page, 'העברה לארכיון')).toHaveCount(0);
    }
  });

  test('a form sent after the session is gone changes nothing', async ({ page, context }) => {
    await openList(page);
    await newSchoolName(page).fill(SCHOOL);
    await context.clearCookies();
    await button(page, 'שמירת בתי הספר').click();
    await expect(page).toHaveURL(LOGIN_URL);
    await expectHomeWithoutSchools(page);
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
      await addSchool(page, SCHOOL);
      await addChair(page, CHAIR);
      await replaceChair(page, NEXT);
      await field(page, 'שם בית הספר').fill('‏​');
      await button(page, 'שמירת השם').click();
      await expect(page.getByText('צריך למלא את השדה.')).toBeVisible();
      await expectHomeSchools(page, [[SCHOOL, chairLine(NEXT)]]);
    } finally {
      await context.close();
    }
  });

  test('on the home page each school appears once, with no links, and nothing moves with reduced motion', async ({ page }) => {
    await openList(page);
    await addSchool(page, RENAMED);
    await addSchool(page, SCHOOL);
    await addChair(page, CHAIR);

    await page.emulateMedia({ reducedMotion: 'reduce' });
    // By name, not by the order they were added.
    await expectHomeSchools(page, [
      [SCHOOL, chairLine(CHAIR)],
      [RENAMED, NO_CHAIR_HOME],
    ]);
    const section = page.locator('#schools');
    await expect(section.getByRole('link')).toHaveCount(0);
    for (const row of await section.getByRole('listitem').all()) await expect(row).toBeVisible();
    await expect
      .poll(() =>
        section.evaluate(
          (element) => element.getAnimations({ subtree: true }).filter((animation) => animation.playState === 'running').length,
        ),
      )
      .toBe(0);
    await expectNoHorizontalOverflow(page);

    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.reload();
    await expect(section.getByRole('listitem')).toHaveCount(2);
    await expectNoHorizontalOverflow(page);
  });
});
