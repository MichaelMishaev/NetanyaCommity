import { render } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import AdminEventPage from './page';

// Synthetic data only.
const { requireAdmin, getAdminEvent, eventForm } = vi.hoisted(() => ({
  eventForm: vi.fn<(props: Record<string, unknown>) => null>(() => null),
  requireAdmin: vi.fn(),
  getAdminEvent: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({
  usePathname: () => '/admin/events',
  useRouter: () => ({}),
  notFound: (): never => {
    throw new Error('NOT_FOUND');
  },
}));
vi.mock('@/db/client', () => ({ getDb: () => ({}) }));
vi.mock('@/server/admin/guard', () => ({ requireAdmin }));
vi.mock('@/server/municipality', () => ({ resolveMunicipality: async () => ({ id: 'city' }) }));
vi.mock('@/server/admin/changes', () => ({
  currentYear: async () => ({ id: 'year', startsOn: '2098-09-01', endsOn: '2099-08-31' }),
}));
vi.mock('@/server/admin/events/service', () => ({ getAdminEvent }));
vi.mock('@/server/admin/events/actions', () => ({ cancelEventAction: async () => {} }));
vi.mock('@/components/admin/EventForm', () => ({ EventForm: eventForm }));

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

const ID = '77000000-0000-4000-8000-000000000051';

async function renderPage() {
  getAdminEvent.mockResolvedValue({
    id: ID,
    title: 'אירוע לבדיקה',
    date: '2099-01-05',
    startTime: '18:00',
    place: null,
    description: null,
    status: 'scheduled',
    past: false,
  });
  return render(await AdminEventPage({ params: Promise.resolve({ id: ID }) }));
}

beforeEach(() => {
  requireAdmin.mockReset().mockResolvedValue(undefined);
  getAdminEvent.mockReset();
  eventForm.mockClear();
});

describe('the admin event page', () => {
  it("gives the form the event's own values in the one date-and-time field, and no lists to choose from", async () => {
    await renderPage();
    const props = eventForm.mock.calls[0]?.[0];
    expect(props?.editing).toEqual({
      id: ID,
      values: { title: 'אירוע לבדיקה', startsAt: '2099-01-05T18:00', place: '', description: '' },
    });
    expect(props?.year).toEqual({ startsOn: '2098-09-01', endsOn: '2099-08-31' });
    expect(props).not.toHaveProperty('types');
    expect(props).not.toHaveProperty('schools');
  });

  it('has no protocol section: protocols stand on their own (D-052)', async () => {
    const { container } = await renderPage();
    expect(container.querySelector('a[href^="/admin/protocols/"]')).toBeNull();
  });

  it('reads nothing without an admin session', async () => {
    const refusal = new Error('redirect to the login');
    requireAdmin.mockRejectedValue(refusal);
    await expect(AdminEventPage({ params: Promise.resolve({ id: ID }) })).rejects.toBe(refusal);
    expect(getAdminEvent).not.toHaveBeenCalled();
  });
});
