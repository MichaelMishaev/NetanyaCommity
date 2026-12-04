import { render, screen, within } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import AdminPage from './page';

const { requireAdmin, getDb } = vi.hoisted(() => ({ requireAdmin: vi.fn(), getDb: vi.fn(() => ({})) }));

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({ usePathname: () => '/admin', useRouter: () => ({}) }));
vi.mock('@/db/client', () => ({ getDb }));
vi.mock('@/server/admin/guard', () => ({ requireAdmin }));
vi.mock('@/server/admin/actions', () => ({ signInAction: vi.fn(), signOutAction: vi.fn() }));

beforeAll(() => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
  }));
  class Observer {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  vi.stubGlobal('IntersectionObserver', Observer);
  vi.stubGlobal('ResizeObserver', Observer);
});

beforeEach(() => {
  requireAdmin.mockReset().mockResolvedValue(undefined);
  getDb.mockClear();
});

const SECTIONS = [
  {
    heading: 'ועדים ונציגים',
    links: [
      { title: 'הנהגת ההורים העירונית', href: '/admin/leadership', description: 'חברי ההנהגה, התפקידים והסדר' },
      { title: 'בתי ספר ונציגים', href: '/admin/schools', description: 'בתי הספר ויושבי ראש הוועדים' },
    ],
  },
  {
    heading: 'אירועים ומסמכים',
    links: [
      { title: 'אירועים', href: '/admin/events', description: 'לוח האירועים' },
      { title: 'פרוטוקולים', href: '/admin/protocols', description: 'פרוטוקולים של ישיבות, גלויים או לא' },
      { title: 'ספרייה', href: '/admin/library', description: 'קבצים להורדה, לפי קטגוריות' },
    ],
  },
];
const LINKS = SECTIONS.flatMap((section) => section.links);

async function renderMain(): Promise<HTMLElement> {
  render(await AdminPage());
  return screen.getByRole('main');
}

/** True when `after` comes later in the document than `before`. */
const follows = (before: Node, after: Node) =>
  Boolean(before.compareDocumentPosition(after) & Node.DOCUMENT_POSITION_FOLLOWING);

describe('the admin home page', () => {
  it('is headed "ניהול", asks what to update under it, and drops the old note', async () => {
    const main = within(await renderMain());
    const h1 = main.getByRole('heading', { level: 1 });
    expect(h1.textContent).toBe('ניהול');
    const prompt = main.getByText('מה תרצו לעדכן?');
    expect(follows(h1, prompt)).toBe(true);
    const [firstSection] = main.getAllByRole('heading', { level: 2 });
    expect(firstSection && follows(prompt, firstSection)).toBe(true);
    expect(document.body.textContent).not.toContain('מסכי העריכה יתווספו כאן.');
  });

  it('has the two sections, each holding its own links in order', async () => {
    const element = await renderMain();
    const outline = [...element.querySelectorAll('h2, a[href^="/admin/"]')].map((node) =>
      node.tagName === 'H2' ? `h2 ${node.textContent}` : node.getAttribute('href'),
    );
    expect(outline).toEqual([...SECTIONS.flatMap((s) => [`h2 ${s.heading}`, ...s.links.map((link) => link.href)]), '/admin/suppliers']);
  });

  it.each(LINKS)('names the link to $href by its title only, and describes it', async ({ title, href, description }) => {
    const main = within(await renderMain());
    const link = main.getByRole('link', { name: title });
    expect(link.getAttribute('href')).toBe(href);
    expect(main.getByRole('link', { name: title, description })).toBe(link);
    // The description is on screen, and tied to the link by aria-describedby.
    const ids = (link.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean);
    expect(ids.map((id) => document.getElementById(id)?.textContent ?? '').join(' ')).toBe(description);
  });

  it('hides its icons from assistive technology', async () => {
    const element = await renderMain();
    const icons = [...element.querySelectorAll('svg, img')];
    expect(icons.length).toBeGreaterThan(0);
    for (const icon of icons) expect(icon.closest('[aria-hidden="true"]'), icon.outerHTML).not.toBeNull();
  });

  it('has a sign-out button', async () => {
    const main = within(await renderMain());
    expect(main.getByRole('button', { name: 'יציאה' })).toBeTruthy();
  });

  it('checks the admin session before anything else', async () => {
    const refusal = new Error('redirect to the login');
    requireAdmin.mockRejectedValue(refusal);
    await expect(async () => AdminPage()).rejects.toBe(refusal);
    expect(requireAdmin).toHaveBeenCalledTimes(1);
    expect(getDb).not.toHaveBeenCalled();
  });
});
