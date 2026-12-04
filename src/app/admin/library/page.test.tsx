import { render, screen } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { libraryAdmin as t } from '@/locales/he/library';
import type { AdminLibraryItem } from '@/server/admin/library/service';
import AdminLibraryPage from './page';

// The state each file shows in the admin list (D-047). Synthetic data only.
const { requireAdmin, listAdminLibrary } = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  listAdminLibrary: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({ usePathname: () => '/admin/library', useRouter: () => ({}) }));
vi.mock('@/db/client', () => ({ getDb: () => ({}) }));
vi.mock('@/server/admin/guard', () => ({ requireAdmin }));
vi.mock('@/server/municipality', () => ({ resolveMunicipality: async () => ({ id: 'city' }) }));
vi.mock('@/server/admin/library/service', () => ({ listAdminLibrary }));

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
  listAdminLibrary.mockReset();
});

const item = (id: string, values: Partial<AdminLibraryItem>): AdminLibraryItem => ({
  id,
  title: `קובץ ${id}`,
  description: null,
  yearLabel: null,
  visible: false,
  archived: false,
  withheld: false,
  updatedAt: new Date('2026-10-01T10:00:00Z'),
  file: { id: `file-${id}`, name: 'a.pdf', contentType: 'application/pdf', size: 10 },
  ...values,
});

function rowOf(id: string): string {
  const row = screen.getByRole('link', { name: `קובץ ${id}` }).closest('li');
  if (!row) throw new Error('The file is in no list item');
  return row.textContent ?? '';
}

describe('the admin library list', () => {
  it.each<[string, Partial<AdminLibraryItem>, string, string]>([
    ['a visible file', { visible: true }, t.visible, t.hidden],
    ['a hidden file', {}, t.hidden, t.visible],
    ['a withheld file stored visible', { visible: true, withheld: true }, t.hidden, t.visible],
    ['a withheld file stored hidden', { withheld: true }, t.hidden, t.visible],
    ['a withheld, archived file stored visible', { visible: true, withheld: true, archived: true }, t.hidden, t.visible],
  ])('says the state of %s', async (_case, values, said, unsaid) => {
    listAdminLibrary.mockResolvedValue([item('1', values)]);
    render(await AdminLibraryPage());
    expect(rowOf('1')).toContain(said);
    expect(rowOf('1')).not.toContain(unsaid);
    expect(screen.getByRole('link', { name: 'קובץ 1' }).getAttribute('href')).toBe('/admin/library/1');
  });

  it('reads nothing without an admin session', async () => {
    const refusal = new Error('redirect to the login');
    requireAdmin.mockRejectedValue(refusal);
    await expect(AdminLibraryPage()).rejects.toBe(refusal);
    expect(listAdminLibrary).not.toHaveBeenCalled();
  });
});
