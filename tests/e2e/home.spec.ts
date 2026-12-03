import { expect, test, type Page } from '@playwright/test';
import { COMMITTEE_NAME, MEMBERS, e2eSeedData } from './fixtures/seed-data';
import { expectNoHorizontalOverflow } from './helpers';

/** The organisation line of the seeded home: organisation · city · school year, as plain text. */
const ORGANISATION_LINE = `ועד ההורים העירוני · ${e2eSeedData.municipality.name} · שנת ${e2eSeedData.academicYear.label}`;

/**
 * The "בקרוב באתר" rows (D-018), in order, with the old section anchors they keep. The bylaws left the
 * card when their text was added (D-020).
 */
const SOON_ROWS = [
  { id: 'schools', title: 'בתי ספר ונציגים', text: 'יופיעו כאן אחרי הבחירות' },
  { id: 'events', title: 'אירועים', text: 'לוחות האירועים לפי סוג יופיעו כאן' },
  { id: 'purchase', title: 'רכישות קבוצתיות', text: 'רכישות משותפות יופיעו כאן כשייפתחו' },
] as const;

/** The chapters of the bylaws, in the order of the published document. */
const BYLAWS_CHAPTERS = [
  'מוסדות מועצת ההורים העירונית',
  'מוסדות המועצה בתוך בית הספר',
  'מועצת ההורים העירונית',
  'בחירות',
  'יום הבחירות',
  'כללי',
  'הצהרה לשמירת סודיות',
  'הצהרה בדבר העדר ניגוד עניינים',
] as const;

/** The leadership section, named by the committee's name alone (the count is not part of it). */
function leadershipSection(page: Page) {
  return page.getByRole('region', { name: COMMITTEE_NAME, exact: true });
}

function soonSection(page: Page) {
  return page.getByRole('region', { name: 'בקרוב באתר', exact: true });
}

function bylawsSection(page: Page) {
  return page.getByRole('region', { name: 'תקנון ועד עירוני', exact: true });
}

/** The vendors card, by its name and line; the tab and the shortcut are named "ספקים" alone. */
function vendorsCard(page: Page) {
  return page.getByRole('link', { name: /^ספקים\s*רשימה פתוחה/ });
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

  test('every full name and position in the leadership shows whole: wrapped if long, never cut', async ({ page }) => {
    const cut = await leadershipSection(page)
      .locator('li span')
      .evaluateAll((spans) =>
        spans
          .filter((span) => span.scrollWidth > span.clientWidth + 1 || getComputedStyle(span).textOverflow === 'ellipsis')
          .map((span) => span.textContent),
      );
    expect(cut).toEqual([]);
  });

  test('the page reads: head, leadership, structure, bylaws, vendors button, then "בקרוב באתר"', async ({ page }) => {
    const order = await page.evaluate(() => {
      const main = document.querySelector('main');
      const parts = [
        main?.querySelector('h1'),
        document.getElementById('leadership'),
        document.getElementById('structure'),
        document.getElementById('bylaws'),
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

  test('"בקרוב באתר" is one card with the three sections without data, short rows with no links', async ({ page }) => {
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
    // Exactly four sections: the leadership, "מהכיתה ועד העיר", the bylaws and "בקרוב באתר".
    await expect(page.locator('main section h2')).toHaveText([
      COMMITTEE_NAME,
      'מהכיתה ועד העיר',
      'תקנון ועד עירוני',
      'בקרוב באתר',
    ]);
  });

  test('an old link to a section without data still lands on its row', async ({ page }) => {
    await page.goto('/#events');
    await expect(page.locator('#events')).toContainText('אירועים');
    await expect(page.locator('#events')).toBeInViewport();
  });

  test('a link to #bylaws lands on the bylaws section, not on a "בקרוב" row (D-020)', async ({ page }) => {
    await page.goto('/#bylaws');
    const section = bylawsSection(page);
    await expect(section).toHaveAttribute('id', 'bylaws');
    await expect(section.getByRole('heading', { level: 2 })).toBeInViewport();
    await expect(soonSection(page).locator('#bylaws')).toHaveCount(0);
  });

  test('"מהכיתה ועד העיר" lists the five institutions in order and links to their chapters', async ({ page }) => {
    const section = page.getByRole('region', { name: 'מהכיתה ועד העיר', exact: true });
    await expect(section.getByRole('listitem').locator('b')).toHaveText([
      'ועד הורים כיתתי',
      'מועצת הורים מוסדית',
      'ועד הורים מוסדי',
      'מועצת ההורים העירונית',
      'ועד ההורים העירוני',
    ]);
    const links = section.getByRole('link');
    await expect(links).toHaveText(['מוסדות המועצה בתוך בית הספר', 'מועצת ההורים העירונית']);
    await expect(links.first()).toHaveAttribute('href', '/bylaws#bylaws-school-institutions');
  });

  test('the bylaws section names the document, shows its four numbers and lists its eight chapters', async ({ page }) => {
    const section = bylawsSection(page);
    await expect(section).toContainText('תקנון ועד הורים עירוני נתניה ומוסדותיה');
    await expect(section).toContainText('התקנון של מועצת ההורים העירונית בנתניה');
    await expect(section.locator('dd')).toHaveText(['15', '2', '1', '3']);
    const rows = section.getByRole('listitem');
    await expect(rows).toHaveCount(BYLAWS_CHAPTERS.length);
    await expect(rows).toContainText([...BYLAWS_CHAPTERS]);
    await expect(section.getByRole('link', { name: /המסמך המקורי \(PDF\)/ })).toHaveAttribute(
      'href',
      'https://beeri.online/documents/netanya-municipal-parent-committee-bylaws.pdf',
    );
  });

  test('a chapter row opens the full text at that chapter', async ({ page }) => {
    await bylawsSection(page).getByRole('link', { name: /^בחירות/ }).click();
    await expect(page).toHaveURL(/\/bylaws#bylaws-elections$/);
    await expect(page.getByRole('heading', { level: 2, name: 'בחירות', exact: true })).toBeInViewport();
  });

  test('the tab bar has only בית and ספקים', async ({ page }) => {
    const tabs = page.getByRole('navigation', { name: 'ניווט ראשי' }).getByRole('link');
    await expect(tabs).toHaveText(['בית', 'ספקים']);
    await expect(tabs.first()).toHaveAttribute('aria-current', 'location');
  });

  test('the topic shortcuts are only the live ones, in page order: הנהגה, תקנון and ספקים', async ({ page }) => {
    const shortcuts = page.getByRole('navigation', { name: 'קפיצה לנושא' }).getByRole('link');
    await expect(shortcuts).toHaveText(['הנהגה', 'תקנון', 'ספקים']);
    await expect(shortcuts.first()).toHaveAttribute('href', '#leadership');
    await expect(shortcuts.nth(1)).toHaveAttribute('href', '#bylaws');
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
    await expect(vendorsCard(page)).toHaveAttribute('href', '/suppliers');
  });

  test('the page does not scroll sideways', async ({ page }) => {
    await expectNoHorizontalOverflow(page);
  });

  test('at 1024px the two columns flow on their own: no hole between their sections', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    const leadership = await page.locator('#leadership').boundingBox();
    const structure = await page.locator('#structure').boundingBox();
    const bylaws = await page.locator('#bylaws').boundingBox();
    const vendors = await vendorsCard(page).boundingBox();
    const soon = await page.locator('#soon').boundingBox();
    expect(leadership && structure && bylaws && vendors && soon).toBeTruthy();
    if (!leadership || !structure || !bylaws || !vendors || !soon) return;
    const follows = (below: { y: number }, above: { y: number; height: number }) =>
      Math.abs(below.y - (above.y + above.height) - 22);
    // The people and the documents side by side, starting at the same height.
    expect(Math.abs(bylaws.y - leadership.y)).toBeLessThanOrEqual(1);
    expect(bylaws.x + bylaws.width).toBeLessThanOrEqual(leadership.x + 1);
    // Each column stacks with the 22px section gap: structure under the leadership; the vendors button
    // under the bylaws, then "בקרוב באתר".
    expect(follows(structure, leadership)).toBeLessThanOrEqual(1);
    expect(follows(vendors, bylaws)).toBeLessThanOrEqual(1);
    expect(follows(soon, vendors)).toBeLessThanOrEqual(1);
    await expectNoHorizontalOverflow(page);
  });

  test('the logo mark moves on its own, and rests with reduced motion (D-026)', async ({ page }) => {
    const layers = page.getByRole('banner').locator('.logo-mark > span');
    await expect(layers).toHaveCount(6);
    const loops = () =>
      layers.evaluateAll((spans) =>
        spans.map((span) =>
          span
            .getAnimations()
            .map((animation) => (animation as CSSAnimation).animationName)
            .filter((name) => name.startsWith('logo-')),
        ),
      );

    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect.poll(loops).toEqual([...Array(5).fill(['logo-lean']), ['logo-sway']]);

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect.poll(loops).toEqual(Array(6).fill([]));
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
