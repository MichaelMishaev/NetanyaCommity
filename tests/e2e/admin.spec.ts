import { createHash } from 'node:crypto';
import { expect, test, type BrowserContext, type Page, type TestInfo } from '@playwright/test';
import { expectNoHorizontalOverflow } from './helpers';

/** The synthetic password whose hash playwright.config.ts gives the server. */
const PASSWORD = 'e2e-synthetic-password-1';
const WRONG_PASSWORD = 'e2e-wrong-password-2';
const COOKIE = 'admin_session';
const SESSION_SECONDS = 12 * 60 * 60;

const COPY = {
  loginTitle: 'כניסת מנהל',
  field: 'סיסמה',
  submit: 'כניסה',
  wrong: 'הסיסמה שגויה.',
  rateLimited: 'יותר מדי ניסיונות. נסו שוב בעוד כמה דקות.',
  adminTitle: 'ניהול',
  adminPrompt: 'מה תרצו לעדכן?',
  signOut: 'יציאה',
} as const;

/** The admin page's links, each with its description. */
const ADMIN_LINKS = [
  ['הנהגת ההורים העירונית', '/admin/leadership', 'חברי ההנהגה, התפקידים והסדר'],
  ['בתי ספר ונציגים', '/admin/schools', 'בתי הספר ויושבי ראש הוועדים'],
  ['אירועים', '/admin/events', 'לוח האירועים'],
  ['פרוטוקולים', '/admin/protocols', 'פרוטוקולים של ישיבות, גלויים או לא'],
  ['ספרייה', '/admin/library', 'קבצים להורדה'],
] as const;
/** Strings that only the signed-in admin page holds: a visitor must never get one. */
const ADMIN_ONLY = ADMIN_LINKS.map(([, , description]) => description);

const LOGIN_URL = /\/admin\/login$/;
const ADMIN_URL = /\/admin$/;

/**
 * A caller address of its own for each test, project, retry and repeat: one server serves them all, and it
 * allows 5 sign-in attempts per address.
 */
function callerHeaders(testInfo: TestInfo): Record<string, string> {
  const seed = `${testInfo.project.name}:${testInfo.testId}:${testInfo.retry}:${testInfo.repeatEachIndex}`;
  const [a = 0, b = 0, c = 0] = createHash('sha256').update(seed).digest();
  return { 'X-Forwarded-For': `10.${a}.${b}.${c}` };
}

// A service worker could send requests without the test's own headers.
test.use({ serviceWorkers: 'block' });

test.beforeEach(async ({ context }, testInfo) => {
  await context.setExtraHTTPHeaders(callerHeaders(testInfo));
});

function passwordField(page: Page) {
  return page.getByLabel(COPY.field, { exact: true });
}

function submitButton(page: Page) {
  return page.getByRole('button', { name: COPY.submit, exact: true });
}

/** One attempt from a fresh login page, so a message on screen is the answer to this attempt. */
async function attempt(page: Page, password: string): Promise<void> {
  await page.goto('/admin/login');
  await passwordField(page).fill(password);
  await submitButton(page).click();
}

async function signIn(page: Page): Promise<void> {
  await attempt(page, PASSWORD);
  await expect(page).toHaveURL(ADMIN_URL);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(COPY.adminTitle);
}

async function sessionCookie(context: BrowserContext) {
  return (await context.cookies()).find((cookie) => cookie.name === COOKIE);
}

async function expectAtLoginWithoutAdminContent(page: Page): Promise<void> {
  await expect(page).toHaveURL(LOGIN_URL);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(COPY.loginTitle);
  for (const text of ADMIN_ONLY) await expect(page.getByText(text)).toHaveCount(0);
  await expect(page.getByRole('button', { name: COPY.signOut, exact: true })).toHaveCount(0);
}

test.describe('the admin area without a session', () => {
  test('/admin leads to the login', async ({ page }) => {
    await page.goto('/admin');
    await expectAtLoginWithoutAdminContent(page);
  });

  test('the answer to /admin holds no admin content, as a page or as page data', async ({ page }, testInfo) => {
    for (const extra of [{}, { RSC: '1' }]) {
      const response = await page.request.get('/admin', {
        maxRedirects: 0,
        headers: { ...callerHeaders(testInfo), ...extra },
      });
      expect(response.status()).toBeLessThan(500);
      const body = await response.text();
      for (const text of ADMIN_ONLY) expect(body).not.toContain(text);
    }
  });

  test('a made-up session cookie is refused', async ({ page, context }, testInfo) => {
    const url = testInfo.project.use.baseURL ?? 'http://localhost:3100';
    const later = Date.now() + SESSION_SECONDS * 1000;
    for (const value of ['1', 'true', String(later), `${later}.${'A'.repeat(43)}`]) {
      await context.addCookies([{ name: COOKIE, value, url }]);
      await page.goto('/admin');
      await expectAtLoginWithoutAdminContent(page);
    }
  });

  test('the login page is Hebrew, kept out of search engines, with targets of 44px or more', async ({ page }) => {
    await page.goto('/admin/login');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(COPY.loginTitle);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    await expect(passwordField(page)).toHaveAttribute('type', 'password');
    for (const target of [passwordField(page), submitButton(page)]) {
      const box = await target.boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    }
    await expectNoHorizontalOverflow(page);
  });

  test('a wrong password says so, sets no cookie and is not sent back', async ({ page, context }) => {
    const answer = page.waitForResponse(
      (response) => response.request().method() === 'POST' && new URL(response.url()).pathname === '/admin/login',
    );
    await attempt(page, WRONG_PASSWORD);
    expect(await (await answer).text()).not.toContain(WRONG_PASSWORD);
    await expect(page.getByText(COPY.wrong)).toBeVisible();
    await expect(page).toHaveURL(LOGIN_URL);
    expect(await sessionCookie(context)).toBeUndefined();
    await expectNoHorizontalOverflow(page);
    await page.goto('/admin');
    await expectAtLoginWithoutAdminContent(page);
  });

  test('the sixth attempt is refused for being one too many, even with the right password', async ({ page, context }) => {
    for (let i = 0; i < 5; i += 1) {
      await attempt(page, WRONG_PASSWORD);
      await expect(page.getByText(COPY.wrong)).toBeVisible();
      await expect(page.getByText(COPY.rateLimited)).toHaveCount(0);
    }
    await attempt(page, PASSWORD);
    await expect(page.getByText(COPY.rateLimited)).toBeVisible();
    await expect(page).toHaveURL(LOGIN_URL);
    expect(await sessionCookie(context)).toBeUndefined();
    await expectNoHorizontalOverflow(page);
  });

  test('/admin leads to the login with JavaScript off too', async ({ browser }, testInfo) => {
    const plainContext = await browser.newContext({
      javaScriptEnabled: false,
      serviceWorkers: 'block',
      extraHTTPHeaders: callerHeaders(testInfo),
      baseURL: testInfo.project.use.baseURL ?? 'http://localhost:3100',
      viewport: testInfo.project.use.viewport ?? null,
    });
    const plain = await plainContext.newPage();
    try {
      await plain.goto('/admin');
      await expectAtLoginWithoutAdminContent(plain);
    } finally {
      await plainContext.close();
    }
  });
});

test.describe('the signed-in admin', () => {
  test.skip(({ browserName }) => browserName === 'webkit', 'WebKit refuses a Secure cookie on http://localhost');

  test('the right password opens the admin page', async ({ page }) => {
    await signIn(page);
    await expect(page.getByText(COPY.adminPrompt)).toBeVisible();
    for (const heading of ['ועדים ונציגים', 'אירועים ומסמכים']) {
      await expect(page.getByRole('heading', { level: 2, name: heading, exact: true })).toBeVisible();
    }
    for (const [title, href, description] of ADMIN_LINKS) {
      const link = page.locator('main').getByRole('link', { name: title, exact: true });
      await expect(link).toHaveAttribute('href', href);
      await expect(link).toHaveAccessibleDescription(description);
      await expect(page.getByText(description)).toBeVisible();
      const row = await link.boundingBox();
      expect(row?.height ?? 0).toBeGreaterThanOrEqual(44);
      expect(row?.height ?? Infinity).toBeLessThan(72);
    }
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    const signOut = page.getByRole('button', { name: COPY.signOut, exact: true });
    await expect(signOut).toBeVisible();
    const box = await signOut.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    await expect(signOut).toBeInViewport();
    await expectNoHorizontalOverflow(page);
    // The session holds on a new request.
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(COPY.adminTitle);
  });

  test('the session cookie is HttpOnly, Secure, SameSite=Lax and lasts 12 hours', async ({ page, context }) => {
    const before = Math.floor(Date.now() / 1000);
    await signIn(page);
    const after = Math.ceil(Date.now() / 1000);
    const cookie = await sessionCookie(context);
    expect(cookie).toMatchObject({ httpOnly: true, secure: true, sameSite: 'Lax', path: '/' });
    expect(cookie?.expires).toBeGreaterThanOrEqual(before + SESSION_SECONDS - 60);
    expect(cookie?.expires).toBeLessThanOrEqual(after + SESSION_SECONDS + 60);
    expect(cookie?.value).not.toContain(PASSWORD);
    expect(await page.evaluate(() => document.cookie)).not.toContain(COOKIE);
  });

  test('a changed session cookie is refused', async ({ page, context }) => {
    await signIn(page);
    const cookie = await sessionCookie(context);
    if (!cookie) throw new Error('No session cookie after signing in');
    const first = cookie.value.startsWith('9') ? '1' : '9';
    await context.addCookies([{ ...cookie, value: `${first}${cookie.value.slice(1)}` }]);
    await page.goto('/admin');
    await expectAtLoginWithoutAdminContent(page);
  });

  test('"יציאה" ends the session', async ({ page, context }) => {
    await signIn(page);
    await page.getByRole('button', { name: COPY.signOut, exact: true }).click();
    await expect.poll(async () => (await sessionCookie(context))?.value ?? '').toBe('');
    await page.goto('/admin');
    await expectAtLoginWithoutAdminContent(page);
  });
});
