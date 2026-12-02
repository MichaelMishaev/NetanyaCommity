import { expect, type Page, type TestInfo } from '@playwright/test';

/** The page must not scroll sideways: the document is no wider than the window. */
export async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(scrollWidth, `scrollWidth ${scrollWidth} should not exceed innerWidth ${innerWidth}`).toBeLessThanOrEqual(innerWidth);
}

/**
 * Letters-and-digits suffix unique to the project and the retry, so projects sharing one database, and a
 * retried test, do not collide on a vendor name.
 */
export function projectSuffix(testInfo: TestInfo): string {
  return `${testInfo.project.name.replace(/[^a-z0-9]/gi, '')}r${testInfo.retry}`;
}

/** A vendor name unique to this project and test, in Hebrew. */
export function uniqueVendorName(testInfo: TestInfo, base: string): string {
  return `${base} ${projectSuffix(testInfo)}`;
}

export function vendorIdFromUrl(url: string): string {
  const match = /\/suppliers\/([^/?#]+)/.exec(new URL(url).pathname);
  const id = match?.[1];
  if (!id || id === 'new') throw new Error(`No vendor id in ${url}`);
  return id;
}
