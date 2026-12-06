import { render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import AdminProtocolsPage from './page';

const { listProtocols } = vi.hoisted(() => ({ listProtocols: vi.fn() }));

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({ usePathname: () => '/admin/protocols', useRouter: () => ({}) }));
vi.mock('@/db/client', () => ({ getDb: () => ({}) }));
vi.mock('@/server/admin/guard', () => ({ requireAdmin: async () => {} }));
vi.mock('@/server/municipality', () => ({ resolveMunicipality: async () => ({ id: 'city' }) }));
vi.mock('@/server/admin/protocols/service', () => ({ listProtocols }));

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

const item = (id: string, title: string, over: Record<string, unknown> = {}) => ({
  id,
  title,
  date: '2026-12-04',
  visible: false,
  archived: false,
  version: 1,
  hasFile: false,
  ...over,
});

async function renderList(list: ReturnType<typeof item>[]) {
  listProtocols.mockResolvedValue(list);
  return render(await AdminProtocolsPage({ searchParams: Promise.resolve({}) }));
}

describe('the admin protocols list (D-052)', () => {
  it('says there are none, and still offers a new protocol', async () => {
    const { container } = await renderList([]);
    expect(screen.getByText('אין פרוטוקולים להצגה.')).toBeTruthy();
    expect(container.querySelector('a[href="/admin/protocols/new"]')).not.toBeNull();
  });

  it('lists protocols by their own title and day, not events, each with its state', async () => {
    const { container } = await renderList([
      item('p1', 'תקנון חדש', { visible: true, hasFile: true }),
      item('p2', 'סיכום שנה', { archived: true, visible: true }),
      item('p3', 'טיוטה'),
    ]);
    expect(container.querySelector('a[href="/admin/protocols/p1"]')?.textContent).toBe('תקנון חדש');
    const text = document.body.textContent ?? '';
    expect(text).toContain('04.12.2026');
    expect(text).toContain('גלוי לכולם · עם קובץ');
    // An archived one is not public, whatever its checkbox says.
    expect(text).toContain('בארכיון');
    expect(text).toContain('לא גלוי');
    for (const gone of ['חסר פרוטוקול', 'טרם נכתב', 'אירוע חדש']) expect(text).not.toContain(gone);
    expect(container.querySelector('a[href="/admin/events/new"]')).toBeNull();
  });
});
