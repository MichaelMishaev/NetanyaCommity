import { render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import AdminProtocolsPage from './page';

const { listMeetings } = vi.hoisted(() => ({ listMeetings: vi.fn() }));

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({ usePathname: () => '/admin/protocols', useRouter: () => ({}) }));
vi.mock('@/db/client', () => ({ getDb: () => ({}) }));
vi.mock('@/server/admin/guard', () => ({ requireAdmin: async () => {} }));
vi.mock('@/server/municipality', () => ({ resolveMunicipality: async () => ({ id: 'city' }) }));
vi.mock('@/server/admin/protocols/service', () => ({ listMeetings }));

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

describe('the admin protocols list without events', () => {
  it('says there are none and links to a new event, not to the types', async () => {
    listMeetings.mockResolvedValue([]);
    const { container } = render(await AdminProtocolsPage({ searchParams: Promise.resolve({}) }));

    expect(screen.getByText('אין אירועים להצגה.')).toBeTruthy();
    expect(container.querySelector('a[href="/admin/events/new"]')).not.toBeNull();
    expect(container.querySelector('a[href="/admin/events/types"]')).toBeNull();
    expect(document.body.textContent).not.toContain('דורש פרוטוקול');
  });
});

const meeting = (eventId: string, title: string, over: Record<string, unknown> = {}) => ({
  eventId,
  title,
  yearLabel: 'תשפ״ז',
  date: '2026-12-04',
  startTime: '18:00',
  past: false,
  cancelled: false,
  protocol: null,
  missing: false,
  ...over,
});

/** The "new protocol" disclosure, found by its summary. */
async function renderNewProtocol(meetings: ReturnType<typeof meeting>[]) {
  listMeetings.mockResolvedValue(meetings);
  render(await AdminProtocolsPage({ searchParams: Promise.resolve({}) }));
  const details = screen.getByText('פרוטוקול חדש', { selector: 'summary' }).closest('details');
  return [...(details?.querySelectorAll('a') ?? [])].map((a) => a.getAttribute('href'));
}

describe('a new protocol (D-044)', () => {
  it('offers the events that have no protocol and are not cancelled, then a new event', async () => {
    const protocol = { id: 'p', visible: false, archived: false, version: 1, hasFile: false };
    const hrefs = await renderNewProtocol([
      meeting('free', 'אסיפה'),
      meeting('written', 'ישיבה', { protocol }),
      meeting('archived', 'ישיבה ישנה', { protocol: { ...protocol, archived: true } }),
      meeting('off', 'ישיבה שבוטלה', { cancelled: true }),
    ]);

    expect(hrefs).toEqual(['/admin/protocols/free', '/admin/events/new']);
  });

  it('is there without any event, and leads to adding one', async () => {
    expect(await renderNewProtocol([])).toEqual(['/admin/events/new']);
  });
});
