import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import AdminNewEventPage from './page';

// A new event needs only a current academic year (D-040). Synthetic data only.
const { requireAdmin, currentYear, eventForm } = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  currentYear: vi.fn(),
  eventForm: vi.fn<(props: Record<string, unknown>) => ReactNode>(),
}));

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({ usePathname: () => '/admin/events/new', useRouter: () => ({}) }));
vi.mock('@/db/client', () => ({ getDb: () => ({}) }));
vi.mock('@/server/admin/guard', () => ({ requireAdmin }));
vi.mock('@/server/municipality', () => ({ resolveMunicipality: async () => ({ id: 'city' }) }));
vi.mock('@/server/admin/changes', () => ({ currentYear }));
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

beforeEach(() => {
  requireAdmin.mockReset().mockResolvedValue(undefined);
  currentYear.mockReset().mockResolvedValue({ id: 'year', startsOn: '2098-09-01', endsOn: '2099-08-31' });
  eventForm.mockReset().mockReturnValue(<p>טופס לבדיקה</p>);
});

describe('the new event page', () => {
  it('shows the form for the current year, asking for no type or school', async () => {
    const { container } = render(await AdminNewEventPage());

    expect(screen.getByText('טופס לבדיקה')).toBeTruthy();
    expect(currentYear).toHaveBeenCalledWith(expect.anything(), 'city');
    const props = eventForm.mock.calls[0]?.[0];
    expect(props?.year).toEqual({ startsOn: '2098-09-01', endsOn: '2099-08-31' });
    expect(props?.editing).toBeUndefined();
    expect(props).not.toHaveProperty('types');
    expect(props).not.toHaveProperty('schools');
    expect(container.querySelector('a[href^="/admin/events/types"]')).toBeNull();
    expect(container.textContent).not.toContain('סוג');
  });

  it('has no form without a current year, and says why', async () => {
    currentYear.mockResolvedValue(null);
    render(await AdminNewEventPage());

    expect(screen.getByText('אין שנת לימודים נוכחית.')).toBeTruthy();
    expect(eventForm).not.toHaveBeenCalled();
  });

  it('reads nothing without an admin session', async () => {
    const refusal = new Error('redirect to the login');
    requireAdmin.mockRejectedValue(refusal);
    await expect(AdminNewEventPage()).rejects.toBe(refusal);
    expect(currentYear).not.toHaveBeenCalled();
  });
});
