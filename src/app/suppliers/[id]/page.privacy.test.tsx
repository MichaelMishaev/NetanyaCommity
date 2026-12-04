import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { Supplier, SupplierRevision } from '@/server/contracts';
import SupplierPage from './page';

const vendorId = '905bc856-1518-4619-95a3-eaca56e732f8';
const currentVendor: Supplier = {
  id: vendorId,
  name: 'ספק בדיקה',
  address: 'כתובת עדכנית 52',
  phone: null,
  note: null,
  categoryIds: [],
  version: 2,
  updatedAt: new Date('2026-12-03T10:00:00Z'),
};
const previousAddress = 'כתובת קודמת פרטית 17';
const previousEditor = 'עורך קודם פרטי';
const latestEditor = 'עורך אחרון פרטי';
const revisions: SupplierRevision[] = [
  {
    name: currentVendor.name,
    address: currentVendor.address,
    phone: currentVendor.phone,
    note: null,
    categoryIds: [],
    revision: 2,
    action: 'update',
    editorName: latestEditor,
    createdAt: currentVendor.updatedAt,
  },
  {
    name: currentVendor.name,
    address: previousAddress,
    phone: currentVendor.phone,
    note: null,
    categoryIds: [],
    revision: 1,
    action: 'create',
    editorName: previousEditor,
    createdAt: new Date('2026-12-02T10:00:00Z'),
  },
];

vi.mock('next/server', () => ({ connection: async () => {} }));
vi.mock('@/components/common/PageShell', () => ({
  PageShell: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}));
vi.mock('@/components/suppliers/data', () => ({
  loadSupplier: async () => ({ kind: 'ok', data: currentVendor }),
  loadSupplierWithHistory: async () => ({ kind: 'ok', data: { supplier: currentVendor, revisions } }),
}));

describe('public supplier detail privacy (F04-M01)', () => {
  it('server-renders the current vendor and edit entry while withholding past values and editor names', async () => {
    const markup = renderToStaticMarkup(await SupplierPage({
      params: Promise.resolve({ id: vendorId }),
      searchParams: Promise.resolve({}),
    }));

    expect(markup).toContain(currentVendor.name);
    expect(markup).toContain(currentVendor.address);
    expect(markup).toContain(`href="/suppliers/${vendorId}/edit"`);
    expect.soft(markup.includes(previousAddress), 'past address in public HTML').toBe(false);
    expect.soft(markup.includes(previousEditor), 'past editor in public HTML').toBe(false);
    expect.soft(markup.includes(latestEditor), 'latest editor in public HTML').toBe(false);
  });
});
