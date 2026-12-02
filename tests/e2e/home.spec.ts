import { expect, test, type Page } from '@playwright/test';
import { COMMITTEE_NAME, MEMBERS, e2eSeedData } from './fixtures/seed-data';
import { expectNoHorizontalOverflow } from './helpers';

/** The organisation line of the seeded home: organisation · city · school year, as plain text. */
const ORGANISATION_LINE = `ועד ההורים העירוני · ${e2eSeedData.municipality.name} · שנת ${e2eSeedData.academicYear.label}`;

/** The "בקרוב באתר" rows (D-018), in order, with the old section anchors they keep. */
const SOON_ROWS = [
  { id: 'schools', title: 'בתי ספר ונציגים', text: 'יופיעו כאן אחרי הבחירות' },
  { id: 'events', title: 'אירועים', text: 'לוחות האירועים לפי סוג יופיעו כאן' },
  { id: 'purchase', title: 'רכישות קבוצתיות', text: 'רכישות משותפות יופיעו כאן כשייפתחו' },
  { id: 'bylaws', title: 'תקנון ועד עירוני', text: 'התקנון יפורסם כאן' },
] as const;

/** The leadership section, named by the committee's name alone (the count is not part of it). */
function leadershipSection(page: Page) {
  return page.getByRole('region', { name: COMMITTEE_NAME, exact: true });
}

function soonSection(page: Page) {
  return page.getByRole('region', { name: 'בקרוב באתר', exact: true });
}

test.describe('information home', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 2, name: COMMITTEE_NAME, exact: true })).toBeVisible();
  });

  test('the document is Hebrew and right-to-left', async ({ page }) => {
    const html = page.locator('html');
    await expect(html).toHaveAttribute('dir', 'rtl');
    await expect(html).toHaveAttribute('lang', 'he');
  });

  test('the h1 reads the site title, and the organisation line names the city and the school year', async ({ page }) => {
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('הנהגת ההורים');
    await expect(page.getByText(ORGANISATION_LINE, { exact: true })).toBeVisible();
  });

  test('the leadership section lists the three members in order, with the count beside its heading', async ({ page }) => {
    const section = leadershipSection(page);
    // The heading's accessible name is the committee's name alone, not "… סה״כ 3".
    await expect(section.getByRole('heading', { level: 2 })).toHaveText(COMMITTEE_NAME);
    await expect(section).toContainText(String(MEMBERS.length));
    const rows = section.getByRole('listitem');
    await expect(rows).toHaveCount(MEMBERS.length);
    // An array asserts the texts in order, one per row.
    await expect(rows).toContainText(MEMBERS.map((member) => member.fullName));
    for (const [index, member] of MEMBERS.entries()) {
      await expect(rows.nth(index)).toContainText(member.positionTitle);
    }
  });

  test('the page reads: head, leadership, vendors button, then "בקרוב באתר"', async ({ page }) => {
    const order = await page.evaluate(() => {
      const main = document.querySelector('main');
      const parts = [
        main?.querySelector('h1'),
        document.getElementById('leadership'),
        main?.querySelector('a[href="/suppliers"]:not(nav a)'),
        document.getElementById('soon'),
      ];
      return parts.every((part, i) => {
        const next = parts[i + 1];
        if (!part) return false;
        return !next || Boolean(part.compareDocumentPosition(next) & Node.DOCUMENT_POSITION_FOLLOWING);
      });
    });
    expect(order).toBe(true);
  });

  test('"בקרוב באתר" is one card with the four sections without data, short rows with no links', async ({ page }) => {
    const section = soonSection(page);
    await expect(section).toBeVisible();
    const rows = section.getByRole('listitem');
    await expect(rows).toHaveCount(SOON_ROWS.length);
    for (const [index, row] of SOON_ROWS.entries()) {
      await expect(rows.nth(index)).toHaveAttribute('id', row.id);
      await expect(rows.nth(index)).toContainText(row.title);
      await expect(rows.nth(index)).toContainText(row.text);
    }
    await expect(section.getByRole('link')).toHaveCount(0);
  });

  test('the five empty-section cards and "דורש תשומת לב" are gone', async ({ page }) => {
    for (const text of [
      'דורש תשומת לב',
      'אין כרגע פריטים שדורשים תשומת לב',
      'עדיין לא הוזנו ועדים לשנה הזו',
      'עדיין לא נוספו אירועים לשנה הזו',
      'אין כרגע רכישה קבוצתית פתוחה',
      'התקנון עדיין לא פורסם כאן',
    ]) {
      await expect(page.getByText(text)).toHaveCount(0);
    }
    await expect(page.locator('#attention')).toHaveCount(0);
    // Exactly two sections: the leadership and "בקרוב באתר".
    await expect(page.locator('main section h2')).toHaveCount(2);
  });

  test('an old link to a section without data still lands on its row', async ({ page }) => {
    await page.goto('/#bylaws');
    await expect(page.locator('#bylaws')).toContainText('תקנון ועד עירוני');
    await expect(page.locator('#bylaws')).toBeInViewport();
  });

  test('the tab bar has only בית and ספקים', async ({ page }) => {
    const tabs = page.getByRole('navigation', { name: 'ניווט ראשי' }).getByRole('link');
    await expect(tabs).toHaveText(['בית', 'ספקים']);
    await expect(tabs.first()).toHaveAttribute('aria-current', 'location');
  });

  test('the topic shortcuts are only the live ones: הנהגה and ספקים', async ({ page }) => {
    const shortcuts = page.getByRole('navigation', { name: 'קפיצה לנושא' }).getByRole('link');
    await expect(shortcuts).toHaveText(['הנהגה', 'ספקים']);
    await expect(shortcuts.first()).toHaveAttribute('href', '#leadership');
    await expect(shortcuts.last()).toHaveAttribute('href', '/suppliers');
  });

  test('no link points to "#"', async ({ page }) => {
    const hrefs = await page.locator('a').evaluateAll((links) => links.map((link) => link.getAttribute('href')));
    expect(hrefs.length).toBeGreaterThan(0);
    expect(hrefs).not.toContain('#');
  });

  test('every link named "ספקים" leads to /suppliers', async ({ page }) => {
    const links = page.getByRole('link', { name: 'ספקים', exact: true });
    // The topic shortcut and the tab bar tab.
    expect(await links.count()).toBeGreaterThanOrEqual(2);
    for (const link of await links.all()) {
      await expect(link).toHaveAttribute('href', '/suppliers');
    }
    await page.getByRole('navigation', { name: 'קפיצה לנושא' }).getByRole('link', { name: 'ספקים' }).click();
    await expect(page).toHaveURL(/\/suppliers$/);
    await expect(page.getByRole('heading', { level: 1, name: 'ספקים' })).toBeVisible();
  });

  test('the vendors button leads to /suppliers', async ({ page }) => {
    await expect(page.getByRole('link', { name: /^ספקים\s*רשימה פתוחה/ })).toHaveAttribute('href', '/suppliers');
  });

  test('the page does not scroll sideways', async ({ page }) => {
    await expectNoHorizontalOverflow(page);
  });

  test('at 1024px the two columns flow on their own: no hole above the vendors button', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    const leadership = await page.locator('#leadership').boundingBox();
    const vendors = await page.getByRole('link', { name: /^ספקים\s*רשימה פתוחה/ }).boundingBox();
    const soon = await page.locator('#soon').boundingBox();
    expect(leadership && vendors && soon).toBeTruthy();
    if (!leadership || !vendors || !soon) return;
    // Side by side, starting at the same height.
    expect(Math.abs(vendors.y - leadership.y)).toBeLessThanOrEqual(1);
    expect(vendors.x + vendors.width).toBeLessThanOrEqual(leadership.x + 1);
    // "בקרוב באתר" follows the vendors button after the 22px section gap.
    expect(Math.abs(soon.y - (vendors.y + vendors.height) - 22)).toBeLessThanOrEqual(1);
    await expectNoHorizontalOverflow(page);
  });

  test('the skip link moves focus to main', async ({ page }) => {
    const skipLink = page.getByRole('link', { name: 'דלגו לתוכן הראשי' });
    // focus() rather than Tab: WebKit's Tab order skips links unless a system setting is on.
    await skipLink.focus();
    await expect(skipLink).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('main#main')).toBeFocused();
  });
});

test.describe('information home without JavaScript', () => {
  test('the leaders, the city and the school year are in the page itself', async ({ browser }, testInfo) => {
    const plainContext = await browser.newContext({
      javaScriptEnabled: false,
      baseURL: testInfo.project.use.baseURL ?? 'http://localhost:3100',
      viewport: testInfo.project.use.viewport ?? null,
    });
    const plain = await plainContext.newPage();
    try {
      await plain.goto('/');
      const section = leadershipSection(plain);
      await expect(section.getByRole('heading', { level: 2 })).toHaveText(COMMITTEE_NAME);
      const rows = section.getByRole('listitem');
      await expect(rows).toHaveCount(MEMBERS.length);
      await expect(rows).toContainText(MEMBERS.map((member) => member.fullName));
      await expect(plain.getByText(ORGANISATION_LINE, { exact: true })).toBeVisible();
      // Nothing is left loading.
      await expect(plain.locator('[aria-busy="true"]')).toHaveCount(0);
      await expect(plain.getByRole('status')).toHaveCount(0);
    } finally {
      await plainContext.close();
    }
  });
});

test.describe('page shell', () => {
  test('on a short page the tab bar rests at the bottom of the screen', async ({ page }) => {
    const response = await page.goto('/no-such-page');
    expect(response?.status()).toBe(404);
    await expect(page.getByRole('heading', { level: 1, name: 'הדף לא נמצא' })).toBeVisible();
    const viewport = page.viewportSize();
    const bar = await page.getByRole('navigation', { name: 'ניווט ראשי' }).boundingBox();
    expect(viewport && bar).toBeTruthy();
    if (!viewport || !bar) return;
    // It floats 12px above the bottom edge, as on a long page, not right under the content.
    expect(bar.y + bar.height).toBeGreaterThan(viewport.height - 40);
    expect(bar.y + bar.height).toBeLessThanOrEqual(viewport.height);
  });
});
