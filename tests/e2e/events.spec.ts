import { createHash } from 'node:crypto';
import { expect, test, type Locator, type Page, type TestInfo } from '@playwright/test';
import { expectNoHorizontalOverflow } from './helpers';
import { sql } from 'drizzle-orm';
import { createDb } from '@/db/client';
import { assertE2eDatabaseUrl, e2eDatabaseUrl } from './env';
import { resetAndSeed } from './setup-db';

/** The synthetic password whose hash playwright.config.ts gives the server (as in admin.spec.ts). */
const PASSWORD = 'e2e-synthetic-password-1';
const UNKNOWN = '30000000-0000-4000-8000-000000000099';
const LOGIN_URL = /\/admin\/login$/;
const LIST_URL = /\/admin\/events([?#].*)?$/;
const TITLE = 'מפגש הנהגה לבדיקה';
const OTHER = 'יום פתוח לבדיקה';
const OLD = 'מפגש שעבר לבדיקה';
const PLACE = 'אולם לבדיקה';
const EMPTY = 'אין אירועים להצגה.';
const YEAR_FROM = -100;
const YEAR_TO = 200;

/** One server allows 5 sign-ins per address, so each test, project and retry has its own. */
function callerHeaders(testInfo: TestInfo): Record<string, string> {
  const seed = `${testInfo.project.name}:${testInfo.testId}:${testInfo.retry}:${testInfo.repeatEachIndex}`;
  const [a = 0, b = 0, c = 0] = createHash('sha256').update(seed).digest();
  return { 'X-Forwarded-For': `10.${a}.${b}.${c}` };
}

test.use({ serviceWorkers: 'block' });

// The seed has no events. Each test starts from it, and later specs expect it.
test.beforeEach(async ({ context }, testInfo) => {
  await context.setExtraHTTPHeaders(callerHeaders(testInfo));
  await resetAndSeed();
  await setYearAroundToday();
});

test.afterAll(async () => {
  await resetAndSeed();
});

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true });
const field = (page: Page, label: string) => page.getByLabel(label, { exact: true });
const heading = (page: Page) => page.getByRole('heading', { level: 1 });
const summary = (page: Page, text: string) => page.locator('summary').filter({ hasText: new RegExp(`^\\s*${text}\\s*$`) });
const row = (scope: Page | Locator, title: string) => scope.getByRole('listitem').filter({ hasText: title });

/** A date `days` from today in Israel, `YYYY-MM-DD`: no test depends on when it runs. */
function inDays(days: number): string {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date());
  return new Date(Date.parse(`${today}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/**
 * Only dates within the current academic year are accepted, so the e2e year is moved around today: no test
 * depends on when it runs.
 */
async function setYearAroundToday(): Promise<void> {
  const url = e2eDatabaseUrl();
  assertE2eDatabaseUrl(url);
  const { db, close } = createDb(url);
  try {
    await db.execute(
      sql`UPDATE academic_year SET starts_on = ${inDays(YEAR_FROM)}, ends_on = ${inDays(YEAR_TO)} WHERE is_current`,
    );
  } finally {
    await close();
  }
}

async function signIn(page: Page): Promise<void> {
  await page.goto('/admin/login');
  await field(page, 'סיסמה').fill(PASSWORD);
  await button(page, 'כניסה').click();
  await expect(page).toHaveURL(/\/admin$/);
}

type Fields = { title?: string; date?: string; time?: string; place?: string; description?: string };

/** The value of the one date-and-time field. */
const moment = (date: string, time = '18:00') => `${date}T${time}`;

async function fillEvent(page: Page, values: Fields): Promise<void> {
  const { title = TITLE, date = inDays(10), time = '18:00', place = PLACE, description = '' } = values;
  await field(page, 'כותרת').fill(title);
  await field(page, 'מועד').fill(moment(date, time));
  await field(page, 'מקום').fill(place);
  await field(page, 'תיאור').fill(description);
}

async function addEvent(page: Page, values: Fields = {}): Promise<void> {
  await page.goto('/admin/events/new');
  await fillEvent(page, values);
  await button(page, 'שמירה').click();
  await expect(page).toHaveURL(LIST_URL);
  await expect(link(page, values.title ?? TITLE)).toBeVisible();
}

async function openEvent(page: Page, title: string): Promise<void> {
  await page.goto('/admin/events');
  await link(page, title).click();
  await expect(heading(page)).toHaveText('עריכת אירוע');
}

async function cancelOpenEvent(page: Page): Promise<void> {
  await expect(button(page, 'אישור הביטול')).toBeHidden();
  await summary(page, 'ביטול האירוע').click();
  await button(page, 'אישור הביטול').click();
  await expect(page).toHaveURL(LIST_URL);
}

async function expectTall(target: Locator, label: string): Promise<void> {
  expect((await target.boundingBox())?.height ?? 0, label).toBeGreaterThanOrEqual(44);
}

async function expectHomeWithoutEvents(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.locator('#soon').getByRole('listitem')).toHaveCount(3);
  await expect(page.locator('#soon #events')).toHaveCount(1);
  await expect(page.locator('#events')).toHaveCount(1);
}

test.describe('events without a session', () => {
  test('every admin page leads to the login', async ({ page }) => {
    for (const path of ['/admin/events', '/admin/events/types', '/admin/events/new', `/admin/events/${UNKNOWN}`]) {
      await page.goto(path);
      await expect(page).toHaveURL(LOGIN_URL);
      await expect(button(page, 'שמירה')).toHaveCount(0);
    }
  });

  test('with no events the home is as before, the list says so, and there are no type calendars', async ({ page }) => {
    await expectHomeWithoutEvents(page);

    await page.goto('/events');
    await expect(heading(page)).toHaveText('אירועים');
    await expect(page.getByText('האירועים של שנת הלימודים הנוכחית.', { exact: true })).toBeVisible();
    await expect(page.getByText(EMPTY)).toBeVisible();
    await expect(page.locator('main a[href^="/events/"]')).toHaveCount(0);
    await expectNoHorizontalOverflow(page);

    for (const id of [UNKNOWN, 'not-a-uuid']) {
      const response = await page.goto(`/events/${id}`);
      expect(response?.status()).toBe(404);
    }
  });
});

test.describe('the signed-in admin keeps the events', () => {
  test.skip(({ browserName }) => browserName === 'webkit', 'WebKit refuses a Secure cookie on http://localhost');

  test('adds an event with the four fields; visitors see it on the home and in the list', async ({ page }) => {
    await signIn(page);
    await page.locator('main').getByRole('link', { name: 'אירועים', exact: true }).click();
    await expect(heading(page)).toHaveText('אירועים');
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    await expectTall(link(page, 'אירוע חדש'), 'new event');
    await expect(page.locator('a[href="/admin/events/types"]')).toHaveCount(0);

    await page.goto('/admin/events/new');
    await expect(heading(page)).toHaveText('אירוע חדש');
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    await expect(field(page, 'מועד')).toHaveAttribute('type', 'datetime-local');
    await expect(field(page, 'מועד')).toHaveAttribute('name', 'startsAt');
    await expect(page.locator('main form select')).toHaveCount(0);
    await expect(page.locator('main form input:not([type="hidden"]), main form textarea')).toHaveCount(4);
    await expectTall(field(page, 'מועד'), 'date and time');
    await expectTall(button(page, 'שמירה'), 'save');
    await expectNoHorizontalOverflow(page);

    const date = inDays(10);
    const longPlace = 'אולם הכנסים הגדול ליד הספרייה העירונית לבדיקה';
    await addEvent(page, { date, place: longPlace, description: 'תיאור לבדיקה' });
    await expectTall(link(page, TITLE), 'event link');
    await expectNoHorizontalOverflow(page);

    await page.goto('/');
    const home = page.locator('#events');
    await expect(home).toHaveCount(1);
    await expect(page.locator('#soon').getByRole('listitem')).toHaveCount(2);
    await expect(page.locator('#soon #events')).toHaveCount(0);
    // Right after the leadership (D-028).
    expect(
      await page.evaluate(() => {
        const follows = (a: string, b: string) => {
          const first = document.querySelector(a);
          const second = document.querySelector(b);
          return !!first && !!second && !!(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);
        };
        return follows('#leadership', '#events');
      }),
    ).toBe(true);
    for (const text of [TITLE, '18:00', longPlace]) await expect(row(home, TITLE)).toContainText(text);
    await expect(row(home, TITLE)).not.toContainText('נציג');
    await expect(row(home, TITLE).locator(`time[datetime^="${date}"]`)).toHaveCount(1);
    await expectTall(home.getByRole('link', { name: 'לכל האירועים' }), 'all events');
    await expect(home.locator('a[href^="/events/"]')).toHaveCount(0);
    await expectNoHorizontalOverflow(page);

    await home.getByRole('link', { name: 'לכל האירועים' }).click();
    await expect(page).toHaveURL(/\/events$/);
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    for (const text of [TITLE, '18:00', longPlace, 'תיאור לבדיקה']) await expect(row(page, TITLE)).toContainText(text);
    await expect(page.locator('main a[href^="/events/"]')).toHaveCount(0);
    await expectNoHorizontalOverflow(page);

    await openEvent(page, TITLE);
    await expect(field(page, 'מועד')).toHaveValue(moment(date));
    await expect(field(page, 'מקום')).toHaveValue(longPlace);
    await expect(field(page, 'תיאור')).toHaveValue('תיאור לבדיקה');
    await expectNoHorizontalOverflow(page);
  });

  test('a new time shows as updated, and a cancellation and its restore show', async ({ page }) => {
    await signIn(page);
    await addEvent(page);
    await addEvent(page, { title: OTHER, time: '19:30' });

    await page.goto('/events');
    await expect(page.getByText('עודכן', { exact: true })).toHaveCount(0);

    await openEvent(page, OTHER);
    await field(page, 'מועד').fill(moment(inDays(10), '19:00'));
    await button(page, 'שמירה').click();
    await expect(page).toHaveURL(LIST_URL);

    await page.goto('/events');
    await expect(row(page, OTHER)).toContainText('עודכן');
    await expect(row(page, OTHER)).toContainText('19:00');
    await expect(row(page, TITLE)).not.toContainText('עודכן');
    await expectNoHorizontalOverflow(page);

    await openEvent(page, OTHER);
    await expectTall(summary(page, 'ביטול האירוע'), 'cancel');
    await cancelOpenEvent(page);
    await page.goto('/events');
    await expect(row(page, OTHER)).toContainText('בוטל');
    await page.goto('/');
    // The home leaves cancelled events out; the full list keeps them.
    await expect(page.locator('#events')).not.toContainText(OTHER);

    await openEvent(page, OTHER);
    await expect(summary(page, 'ביטול האירוע')).toHaveCount(0);
    await expectTall(button(page, 'שחזור האירוע'), 'restore');
    await button(page, 'שחזור האירוע').click();
    await expect(page).toHaveURL(LIST_URL);
    await page.goto('/events');
    await expect(row(page, OTHER)).not.toContainText('בוטל');
    await expect(row(page, OTHER)).toContainText('עודכן');
  });

  test('an edited event keeps its identity and drops a cleared description from the public list', async ({
    page,
    context,
  }) => {
    const description = 'תיאור שיוסר בבדיקה';
    const renamed = 'יום היכרות עירוני לבדיקה';
    const newPlace = 'ספרייה לבדיקה';
    await signIn(page);
    await addEvent(page, { description });
    await openEvent(page, TITLE);
    const editUrl = new URL(page.url()).pathname;
    await field(page, 'כותרת').fill(renamed);
    await field(page, 'מקום').fill(newPlace);
    await field(page, 'תיאור').clear();
    await button(page, 'שמירה').click();

    await expect(page).toHaveURL(LIST_URL);
    await expect(link(page, TITLE)).toHaveCount(0);
    await expect(link(page, renamed)).toHaveAttribute('href', editUrl);
    await link(page, renamed).click();
    await expect(page).toHaveURL(editUrl);
    await page.reload();
    await expect(field(page, 'מקום')).toHaveValue(newPlace);
    await expect(field(page, 'תיאור')).toHaveValue('');

    await context.clearCookies();
    await page.goto('/events');
    await expect(row(page, TITLE)).toHaveCount(0);
    await expect(row(page, renamed)).toContainText(newPlace);
    await expect(row(page, renamed)).toContainText('עודכן');
    await expect(page.locator('main')).not.toContainText(description);
    await expectNoHorizontalOverflow(page);
  });

  test('past events stand apart and leave the home with no upcoming ones', async ({ page }) => {
    await signIn(page);
    await addEvent(page, { title: OLD, date: inDays(-10) });

    await page.goto('/');
    // With nothing coming, the calendar opens on today (D-045).
    await expect(page.locator('#events')).toContainText('אין אירועים ביום הזה.');
    await expect(page.locator('#events')).not.toContainText(OLD);

    await addEvent(page);
    await expect(page.getByRole('heading', { name: 'אירועים קודמים' })).toBeVisible();
    for (const [path, items] of [
      ['/admin/events', link],
      ['/events', row],
    ] as const) {
      await page.goto(path);
      const upcoming = await items(page, TITLE).boundingBox();
      const past = await items(page, OLD).boundingBox();
      expect(upcoming && past && upcoming.y < past.y, path).toBe(true);
    }
    await page.goto('/');
    await expect(row(page.locator('#events'), TITLE)).toHaveCount(1);
    await expect(page.locator('#events')).not.toContainText(OLD);
  });

  test('refused input stays on the page with its message and the typed values', async ({ page }) => {
    await signIn(page);
    for (const id of [UNKNOWN, 'not-a-uuid', 'types']) {
      const response = await page.goto(`/admin/events/${id}`);
      expect(response?.status()).toBeLessThan(500);
      await expect(button(page, 'שמירה')).toHaveCount(0);
    }

    await page.goto('/admin/events/new');
    await fillEvent(page, { title: '\u200f\u200b', description: 'תיאור לבדיקה' });
    await button(page, 'שמירה').click();
    await expect(page.getByText('צריך למלא את השדה.')).toBeVisible();
    await expect(field(page, 'מועד')).toHaveValue(moment(inDays(10)));
    await expect(field(page, 'מקום')).toHaveValue(PLACE);
    await expect(field(page, 'תיאור')).toHaveValue('תיאור לבדיקה');
    await expectNoHorizontalOverflow(page);

    await expect(field(page, 'מועד')).toHaveAttribute('min', new RegExp(`^${inDays(YEAR_FROM)}T00:00`));
    await expect(field(page, 'מועד')).toHaveAttribute('max', new RegExp(`^${inDays(YEAR_TO)}T23:59`));
    await fillEvent(page, { date: inDays(YEAR_TO + 1) });
    await button(page, 'שמירה').click();
    await expect(page.getByText('התאריך מחוץ לשנת הלימודים הנוכחית.')).toBeVisible();
    await expect(field(page, 'מועד')).toHaveValue(moment(inDays(YEAR_TO + 1)));
    await expectNoHorizontalOverflow(page);

    // D-043: a place is required.
    for (const place of ['', ' \u200f\u200b ']) {
      await page.goto('/admin/events/new');
      await fillEvent(page, { place });
      await button(page, 'שמירה').click();
      await expect(page.getByText('צריך למלא את השדה.')).toBeVisible();
      await expect(field(page, 'מקום')).toHaveAttribute('aria-invalid', 'true');
      await expect(field(page, 'כותרת')).toHaveValue(TITLE);
      await expect(field(page, 'מועד')).toHaveValue(moment(inDays(10)));
    }
    await expectHomeWithoutEvents(page);
  });

  test('a form sent after the session is gone changes nothing', async ({ page, context }) => {
    await signIn(page);
    await page.goto('/admin/events/new');
    await fillEvent(page, {});
    await context.clearCookies();
    await button(page, 'שמירה').click();
    await expect(page).toHaveURL(LOGIN_URL);
    await expectHomeWithoutEvents(page);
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
      await signIn(page);
      await page.goto('/admin/events/new');
      await fillEvent(page, { title: '\u200f' });
      await button(page, 'שמירה').click();
      await expect(page.getByText('צריך למלא את השדה.')).toBeVisible();
      await expect(field(page, 'מקום')).toHaveValue(PLACE);
      await expect(field(page, 'מועד')).toHaveValue(moment(inDays(10)));
      await field(page, 'כותרת').fill(TITLE);
      await button(page, 'שמירה').click();
      await expect(page).toHaveURL(LIST_URL);

      await openEvent(page, TITLE);
      await cancelOpenEvent(page);
      await page.goto('/events');
      await expect(row(page, TITLE)).toContainText('בוטל');
    } finally {
      await context.close();
    }
  });
});
