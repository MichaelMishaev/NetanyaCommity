import { render, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { SupplierListItem } from '@/server/contracts';
import { VendorRow } from './VendorRow';

// Synthetic data only.
const mobile: SupplierListItem = {
  id: 'a1', name: 'ספק בדיקה', address: 'רחוב הניסיון 1', phone: '052-1234567', note: 'הערה', categoryIds: ['t1'],
};
const row = (vendor: SupplierListItem) => render(<ul><VendorRow vendor={vendor} types={[]} /></ul>).container;

describe('VendorRow', () => {
  it('links the name to the vendor and offers a call and WhatsApp outside that link', () => {
    const view = within(row(mobile));
    const name = view.getByRole('link', { name: 'ספק בדיקה' });
    expect(name.getAttribute('href')).toBe('/suppliers/a1');
    const call = view.getByRole('link', { name: /התקשרות/ });
    expect(call.getAttribute('href')).toBe('tel:0521234567');
    expect(within(call).getByText('052-1234567').getAttribute('dir')).toBe('ltr');
    expect(view.getByRole('link', { name: /וואטסאפ/ }).getAttribute('href')).toBe('https://wa.me/972521234567');
    expect(name.querySelector('a')).toBeNull();
    expect(view.getByText('הערה')).toBeTruthy();
    expect(view.getByText('רחוב הניסיון 1')).toBeTruthy();
  });

  it('offers no WhatsApp for a landline, says when there is no phone, and leaves a missing address out', () => {
    expect(within(row({ ...mobile, phone: '09-1234567' })).queryByRole('link', { name: /וואטסאפ/ })).toBeNull();
    const view = within(row({ ...mobile, phone: null, address: null, note: null }));
    expect(view.getByText('לא צוין טלפון')).toBeTruthy();
    expect(view.queryByText('לא צוינה כתובת')).toBeNull();
  });
});
