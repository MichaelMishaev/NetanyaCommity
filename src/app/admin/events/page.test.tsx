import { render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { AdminEvent } from '@/server/contracts';
import AdminEventsPage from './page';

const { listAdminEvents } = vi.hoisted(() => ({ listAdminEvents: vi.fn() }));

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({ usePathname: () => '/admin/events', useRouter: () => ({}) }));
vi.mock('@/db/client', () => ({ getDb: () => ({}) }));
vi.mock('@/server/admin/guard', () => ({ requireAdmin: async () => {} }));
vi.mock('@/server/municipality', () => ({ resolveMunicipality: async () => ({ id: 'city' }) }));
vi.mock('@/server/admin/changes', () => ({
  currentYear: async () => ({ id: 'year', startsOn: '2098-09-01', endsOn: '2099-08-31' }),
}));
vi.mock('@/server/admin/events/service', () => ({ listAdminEvents }));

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

// Synthetic data only.
function make(title: string, extra: Partial<AdminEvent> = {}): AdminEvent {
  return {
    id: title,
    title,
    date: '2099-01-05',
    startTime: '18:00',
    place: null,
    description: null,
    status: 'scheduled',
    past: false,
    ...extra,
  };
}

describe('the admin events list', () => {
  it('lists the upcoming events and then the past ones, with their time and state', async () => {
    listAdminEvents.mockResolvedValue([
      make('אירוע שעבר', { date: '2098-09-05', past: true }),
      make('אירוע קרוב', { startTime: '17:15' }),
      make('אירוע שבוטל', { status: 'cancelled' }),
      make('אירוע שעודכן', { status: 'changed' }),
    ]);
    render(await AdminEventsPage());
    const link = (title: string) => screen.getByRole('link', { name: title });
    const rowOf = (title: string) => link(title).closest('li')?.textContent ?? '';

    expect(link('אירוע קרוב').getAttribute('href')).toBe('/admin/events/אירוע קרוב');
    expect(rowOf('אירוע קרוב')).toContain('17:15');
    expect(rowOf('אירוע שבוטל')).toContain('בוטל');
    expect(rowOf('אירוע שעודכן')).toContain('עודכן');
    expect(
      Boolean(link('אירוע שעודכן').compareDocumentPosition(link('אירוע שעבר')) & Node.DOCUMENT_POSITION_FOLLOWING),
    ).toBe(true);
  });

  it('has a new event link, and nothing about types, representatives or overlaps', async () => {
    listAdminEvents.mockResolvedValue([make('אירוע קרוב')]);
    const { container } = render(await AdminEventsPage());

    expect(screen.getByRole('link', { name: 'אירוע חדש' }).getAttribute('href')).toBe('/admin/events/new');
    expect(container.querySelector('a[href^="/admin/events/types"]')).toBeNull();
    for (const text of ['סוג', 'נציג', 'חופף', 'undefined', 'null']) expect(container.textContent).not.toContain(text);
  });
});
