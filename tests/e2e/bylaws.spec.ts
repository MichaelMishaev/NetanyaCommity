import { expect, test } from '@playwright/test';
import { expectNoHorizontalOverflow } from './helpers';

const TITLE = 'תקנון ועד הורים עירוני נתניה ומוסדותיה';

/** The chapters of the published document, in order, with the anchor each has on the page. */
const CHAPTERS = [
  { anchor: 'bylaws-council-institutions', title: 'מוסדות מועצת ההורים העירונית' },
  { anchor: 'bylaws-school-institutions', title: 'מוסדות המועצה בתוך בית הספר' },
  { anchor: 'bylaws-city-council', title: 'מועצת ההורים העירונית' },
  { anchor: 'bylaws-elections', title: 'בחירות' },
  { anchor: 'bylaws-election-day', title: 'יום הבחירות' },
  { anchor: 'bylaws-general', title: 'כללי' },
  { anchor: 'bylaws-confidentiality', title: 'הצהרה לשמירת סודיות' },
  { anchor: 'bylaws-conflict-of-interest', title: 'הצהרה בדבר העדר ניגוד עניינים' },
] as const;

const PDF = 'https://beeri.online/documents/netanya-municipal-parent-committee-bylaws.pdf';

test.describe('the bylaws page (D-020)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/bylaws');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });

  test('is named by the document, in Hebrew, with its own browser title', async ({ page }) => {
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(TITLE);
    await expect(page).toHaveTitle('תקנון ועד עירוני · ועד ההורים');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  });

  test('has the eight chapters in order, each a section with its heading', async ({ page }) => {
    await expect(page.locator('main section h2')).toHaveText(CHAPTERS.map((chapter) => chapter.title));
    for (const chapter of CHAPTERS) {
      await expect(page.locator(`section#${chapter.anchor}`)).toHaveCount(1);
    }
  });

  test('shows the text as published: the first clause, a sub-clause and the closing note', async ({ page }) => {
    const first = page.locator('#bylaws-council-institutions');
    await expect(first).toContainText('המועצה היא גוף א-פוליטי. מוסדותיה, פעיליה ונציגיה ימנעו מלקיים תלות פוליטית או מפלגתית מקומית.');
    await expect(first).toContainText('עובד הוראה באחד ממוסדות החינוך העירוניים בנתניה.');
    await expect(page.locator('#bylaws-city-council')).toContainText('מספר חברי הועד יהיה 15');
    await expect(page.locator('#bylaws-conflict-of-interest')).toContainText('הבהרה למגיש המועמדות: חובה לחתום בשני המקומות.');
  });

  test('a chapter chip jumps to its chapter', async ({ page }) => {
    const chips = page.getByRole('navigation', { name: 'פרקי התקנון' }).getByRole('link');
    await expect(chips).toHaveText(CHAPTERS.map((chapter) => chapter.title));
    await chips.filter({ hasText: 'יום הבחירות' }).click();
    await expect(page).toHaveURL(/#bylaws-election-day$/);
    await expect(page.getByRole('heading', { level: 2, name: 'יום הבחירות', exact: true })).toBeInViewport();
  });

  test('links to the original above the contents and opens it in a new tab', async ({ page }) => {
    await expect(page.getByText(/הנוסח המחייב הוא המסמך המקורי/)).toBeVisible();
    const pdf = page.getByRole('link', { name: /המסמך המקורי \(PDF\)/ });
    await expect(pdf).toBeInViewport({ ratio: 1 });
    await expect(pdf).toHaveCount(1);
    expect(await pdf.evaluate((link) => {
      const toc = document.getElementById('bylaws-toc');
      return toc !== null && Boolean(link.compareDocumentPosition(toc) & Node.DOCUMENT_POSITION_FOLLOWING);
    })).toBe(true);
    await expect(pdf).toHaveAttribute('href', PDF);
    await expect(pdf).toHaveAttribute('target', '_blank');
    await expect(pdf).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(page.locator('a[href="https://beeri.online/he/municipal-bylaws"]')).toHaveCount(0);
    await expect(page.getByRole('link', { name: /התקנון באתר בארי/ })).toHaveCount(0);
  });

  test('the top bar starts with a way back to the home', async ({ page }) => {
    const back = page.locator('header').getByRole('link', { name: 'בית', exact: true });
    await expect(back).toHaveAttribute('href', '/');
    await back.click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('הנהגת ההורים');
  });

  test('the footer marks the bylaws tab as the current page', async ({ page }) => {
    const tabs = page.getByRole('navigation', { name: 'ניווט ראשי' }).getByRole('link');
    await expect(tabs).toHaveText(['בית', 'ספקים', 'תקנון']);
    await expect(page.getByRole('navigation', { name: 'ניווט ראשי' }).locator('[aria-current="page"]')).toHaveText('תקנון');
  });

  test('the page does not scroll sideways, even where the text holds a long blank line', async ({ page }) => {
    await expectNoHorizontalOverflow(page);
    await page.locator('#bylaws-confidentiality').scrollIntoViewIfNeeded();
    await expectNoHorizontalOverflow(page);
  });
});

test.describe('the bylaws page without JavaScript', () => {
  test('the whole text is in the page itself', async ({ browser }, testInfo) => {
    const plainContext = await browser.newContext({
      javaScriptEnabled: false,
      baseURL: testInfo.project.use.baseURL ?? 'http://localhost:3100',
      viewport: testInfo.project.use.viewport ?? null,
    });
    const plain = await plainContext.newPage();
    try {
      await plain.goto('/bylaws');
      await expect(plain.getByRole('heading', { level: 1 })).toHaveText(TITLE);
      await expect(plain.locator('main section h2')).toHaveCount(CHAPTERS.length);
      // 145 points in the published document, each a list item under a chapter.
      await expect(plain.locator('main section li')).toHaveCount(145);
      await expect(plain.locator('#bylaws-general')).toContainText('תקנון זה יכנס לתוקפו לאחר אישורו ע"י מועצת ההורים העירונית ברוב רגיל.');
    } finally {
      await plainContext.close();
    }
  });
});
