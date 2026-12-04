import { render, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { Supplier } from '@/server/contracts';
import SupplierPage from './page';

// Synthetic data only.
const vendorId = '905bc856-1518-4619-95a3-eaca56e732f8';
const base: Supplier = {
  id: vendorId,
  name: 'ספק בדיקה',
  address: 'רחוב הניסיון 1',
  phone: '052-1234567',
  note: 'אולם לטקסים',
  categoryIds: ['t1'],
  version: 2,
  updatedAt: new Date('2026-12-03T10:00:00Z'),
};
let vendor: Supplier = base;

vi.mock('next/server', () => ({ connection: async () => {} }));
vi.mock('@/components/common/PageShell', () => ({
  PageShell: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}));
vi.mock('@/components/suppliers/data', () => ({
  loadSupplier: async () => ({ kind: 'ok', data: vendor }),
  loadCategories: async () => ({ kind: 'ok', data: [{ id: 't1', name: 'הגברה', icon: 'speaker', hue: 'amber' }] }),
}));

async function page(current: Supplier) {
  vendor = current;
  const element = await SupplierPage({
    params: Promise.resolve({ id: vendorId }),
    searchParams: Promise.resolve({}),
  });
  return within(render(element).container);
}

const editHref = `/suppliers/${vendorId}/edit`;

describe('vendor detail layout', () => {
  it('shows the note and types under the name, without field labels', async () => {
    const view = await page(base);
    expect(view.getByText('אולם לטקסים')).toBeTruthy();
    expect(view.getByRole('link', { name: 'הגברה' }).getAttribute('href')).toBe('/suppliers/types/t1');
    expect(view.queryByText('מה הספק נותן')).toBeNull();
    expect(view.queryByText('סוג')).toBeNull();
  });

  it('makes the whole phone row the call link, and keeps the address in the contact list', async () => {
    const view = await page(base);
    const call = view.getByRole('link', { name: /052-1234567/ });
    expect(call.getAttribute('href')).toBe('tel:0521234567');
    expect(call.textContent).toContain('לחצו כדי להתקשר');
    expect(within(call).getByText('052-1234567').getAttribute('dir')).toBe('ltr');
    expect(call.closest('dl')?.textContent).toContain('רחוב הניסיון 1');
    expect(view.queryByRole('link', { name: /הוספת/ })).toBeNull();
    expect(view.getByRole('link', { name: 'עריכה' }).getAttribute('href')).toBe(editHref);
  });

  it('offers to add a missing address or phone through the edit page', async () => {
    const view = await page({ ...base, address: null, phone: null });
    for (const [missing, action] of [['לא צוינה כתובת', 'הוספת כתובת'], ['לא צוין טלפון', 'הוספת טלפון']] as const) {
      const link = view.getByRole('link', { name: new RegExp(action) });
      expect(link.getAttribute('href')).toBe(editHref);
      expect(link.textContent).toContain(missing);
    }
  });
});
