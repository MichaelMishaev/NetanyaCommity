import { render, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { SupplierListItem } from '@/server/contracts';
import { SupplierListView } from './SupplierListView';

// Synthetic data only.
const items: SupplierListItem[] = [
  { id: 'a1', name: 'ספק בדיקה א', address: 'רחוב הניסיון 1', phone: '09-1234567' },
  { id: 'b2', name: 'ספק בדיקה ב', address: null, phone: null },
];

describe('SupplierListView', () => {
  it('ok: a row per vendor linking to its page, with address and a left-to-right phone', () => {
    const { container } = render(<SupplierListView state={{ kind: 'ok', data: items }} />);
    const view = within(container);

    const links = view.getAllByRole('link');
    expect(links.map((link) => link.getAttribute('href'))).toEqual(['/suppliers/a1', '/suppliers/b2']);
    expect(within(links[0] as HTMLElement).getByText('ספק בדיקה א')).toBeTruthy();
    expect(within(links[0] as HTMLElement).getByText('רחוב הניסיון 1')).toBeTruthy();
    const phone = within(links[0] as HTMLElement).getByText('09-1234567');
    expect(phone.closest('[dir="ltr"]')).not.toBeNull();
  });

  it('ok: every row leads with the same decorative vendors mark, not a person-style initials avatar', () => {
    const { container } = render(<SupplierListView state={{ kind: 'ok', data: items }} />);
    for (const link of within(container).getAllByRole('link')) {
      const mark = link.firstElementChild as HTMLElement;
      expect(mark.getAttribute('aria-hidden')).toBe('true');
      expect(mark.querySelector('svg')).not.toBeNull();
      expect(mark.textContent).toBe('');
      expect(mark.className).toContain('rounded-square');
      expect(mark.className).toContain('bg-suppliers-soft');
    }
  });

  it('ok: missing address and phone read as words, not blanks', () => {
    const { container } = render(<SupplierListView state={{ kind: 'ok', data: items }} />);
    const second = within(container).getAllByRole('link')[1] as HTMLElement;
    expect(within(second).getByText('לא צוינה כתובת')).toBeTruthy();
    expect(within(second).getByText('לא צוין טלפון')).toBeTruthy();
  });

  it('empty: says there are no vendors yet', () => {
    const { container } = render(<SupplierListView state={{ kind: 'ok', data: [] }} />);
    const view = within(container);
    expect(view.getByText('עדיין אין ספקים ברשימה')).toBeTruthy();
    expect(view.queryAllByRole('listitem')).toHaveLength(0);
  });

  it('error: says the list could not load', () => {
    const { container } = render(<SupplierListView state={{ kind: 'error' }} />);
    const view = within(container);
    expect(view.getByRole('alert')).toBeTruthy();
    expect(view.getByText('לא הצלחנו לטעון את רשימת הספקים')).toBeTruthy();
  });
});
