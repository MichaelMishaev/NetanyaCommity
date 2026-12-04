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
