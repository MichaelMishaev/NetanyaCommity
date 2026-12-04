import { render, screen } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { libraryAdmin as t } from '@/locales/he/library';
import type { AdminLibraryItemDetail } from '@/server/admin/library/service';
import AdminLibraryItemPage from './page';

// A file's admin page, withheld or not, and the duplicate-upload message (D-047). Synthetic data only.
const { requireAdmin, getAdminLibraryItem } = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  getAdminLibraryItem: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({
  usePathname: () => '/admin/library',
  useRouter: () => ({}),
  notFound: (): never => {
    throw new Error('NOT_FOUND');
  },
}));
vi.mock('@/db/client', () => ({ getDb: () => ({}) }));
vi.mock('@/server/admin/guard', () => ({ requireAdmin }));
vi.mock('@/server/municipality', () => ({ resolveMunicipality: async () => ({ id: 'city' }) }));
vi.mock('@/server/admin/library/service', () => ({ getAdminLibraryItem }));
vi.mock('@/server/admin/library/actions', () => ({
  updateItemAction: async () => ({ status: 'idle' }),
  archiveItemAction: async () => {},
}));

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
  getAdminLibraryItem.mockReset();
});

const ID = '77000000-0000-4000-8000-000000000071';
const UPLOAD_ACTION = `/admin/library/upload/${ID}`;
const file = { id: 'file-1', name: 'a.pdf', contentType: 'application/pdf', size: 10 };

async function renderPage(values: Partial<AdminLibraryItemDetail> = {}, error?: string) {
  getAdminLibraryItem.mockResolvedValue({
    id: ID,
    title: 'נוהל לבדיקה',
    description: 'תיאור לבדיקה',
    yearLabel: null,
    visible: true,
    archived: false,
    withheld: false,
    updatedAt: new Date('2026-10-01T10:00:00Z'),
    file,
    versions: [{ version: 1, file, createdAt: new Date('2026-10-01T10:00:00Z') }],
    ...values,
  } satisfies AdminLibraryItemDetail);
  return render(
    await AdminLibraryItemPage({
      params: Promise.resolve({ id: ID }),
      searchParams: Promise.resolve(error === undefined ? {} : { error }),
    }),
  );
}

const radios = (container: HTMLElement) =>
  [...container.querySelectorAll<HTMLInputElement>('input[type="radio"][name="visible"]')];

/** What both kinds of file keep: editing the details, the versions and archiving. */
function expectDetails(container: HTMLElement) {
  expect(screen.getByDisplayValue('נוהל לבדיקה').getAttribute('name')).toBe('title');
  expect(screen.getByDisplayValue('תיאור לבדיקה').getAttribute('name')).toBe('description');
  expect(screen.getByRole('button', { name: t.save })).toBeTruthy();
  expect(container.querySelector('a[href="/files/file-1"]')).not.toBeNull();
  expect(screen.getByRole('button', { name: t.archiveConfirm, hidden: true })).toBeTruthy();
}

describe('the admin page of a file', () => {
  it.each([true, false])('stored visible %s: has the visibility choice and the new-version upload', async (visible) => {
    const { container } = await renderPage({ visible });
    expect(radios(container).map((radio) => [radio.value, radio.checked])).toEqual([
      ['false', !visible],
      ['true', visible],
    ]);
    const form = container.querySelector(`form[action="${UPLOAD_ACTION}"]`);
    expect(form?.getAttribute('method')).toBe('post');
    expect(form?.querySelector('input[type="file"][name="file"]')).not.toBeNull();
    expect(screen.queryByText(t.withheld)).toBeNull();
    expectDetails(container);
  });

  it.each([true, false])('withheld, stored visible %s: explains, and offers neither', async (visible) => {
    const { container } = await renderPage({ visible, withheld: true });
    expect(screen.getByText(t.withheld)).toBeTruthy();
    expect(radios(container)).toEqual([]);
    expect(container.querySelector('[name="visible"][value="true"]')).toBeNull();
    expect(container.querySelector(`form[action="${UPLOAD_ACTION}"]`)).toBeNull();
    expect(container.querySelector('input[type="file"]')).toBeNull();
    expect(screen.queryByRole('heading', { name: t.newVersion })).toBeNull();
    expectDetails(container);
  });

  it('after a duplicate upload says so, with the text of uploadErrors.duplicate', async () => {
    const messages: Record<string, string> = t.uploadErrors;
    expect(messages.duplicate, 'libraryAdmin.uploadErrors.duplicate').toBeTruthy();
    expect(messages.duplicate).not.toBe(messages.failed);
    await renderPage({}, 'duplicate');
    expect(screen.getByRole('alert').textContent).toBe(messages.duplicate);
  });

  it('the duplicate message does not claim that only the visibility was unchanged', () => {
    const message: string = (t.uploadErrors as Record<string, string>).duplicate ?? '';
    expect(message).toBeTruthy();
    // The details (the description among them) were not changed either, so a mention of visibility alone misleads.
    if (message.includes('נראות')) expect(message).toMatch(/פרט|תיאור/);
  });

  it('after a refused new version of a withheld file says so, with the text of uploadErrors.withheld', async () => {
    const messages: Record<string, string> = t.uploadErrors;
    expect(messages.withheld, 'libraryAdmin.uploadErrors.withheld').toBeTruthy();
    expect(messages.withheld).not.toBe(messages.failed);
    expect(messages.withheld).not.toBe(messages.duplicate);
    await renderPage({ withheld: true }, 'withheld');
    expect(screen.getByRole('alert').textContent).toBe(messages.withheld);
  });

  it('reads nothing without an admin session', async () => {
    const refusal = new Error('redirect to the login');
    requireAdmin.mockRejectedValue(refusal);
    await expect(
      AdminLibraryItemPage({ params: Promise.resolve({ id: ID }), searchParams: Promise.resolve({}) }),
    ).rejects.toBe(refusal);
    expect(getAdminLibraryItem).not.toHaveBeenCalled();
  });
});
