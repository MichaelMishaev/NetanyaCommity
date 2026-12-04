import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { SupplierCategory, SupplierListItem } from '@/server/contracts';
import { VendorBrowser } from './VendorBrowser';

// Synthetic data only.
const categories: SupplierCategory[] = [
  { id: 't1', name: 'צלמים', icon: 'camera', hue: 'coral' },
  { id: 't2', name: 'הגברה', icon: 'unknown-icon', hue: 'amber' },
  { id: 't3', name: 'סוג ריק', icon: 'bag', hue: 'sky' },
];
const vendor = (id: string, name: string, categoryIds: string[]): SupplierListItem => ({
  id, name, address: null, phone: null, note: null, categoryIds,
});
const suppliers = [vendor('a', 'ספק אלף', ['t1', 't2']), vendor('b', 'ספק בית', ['t2'])];
const ok = (list = suppliers) => ({ kind: 'ok' as const, data: { suppliers: list, categories } });

function tiles(container: HTMLElement) {
  return [...container.querySelectorAll<HTMLAnchorElement>('[data-testid="type-tiles"] a')];
}

describe('VendorBrowser', () => {
  it('shows a tile with a count for each type that has vendors', () => {
    const { container } = render(<VendorBrowser state={ok()} typeId={null} initialQuery="" />);
    expect(tiles(container).map((a) => [a.getAttribute('href'), a.textContent])).toEqual([
      ['/suppliers/types/t1', 'צלמיםספק אחד'],
      ['/suppliers/types/t2', 'הגברה2 ספקים'],
    ]);
  });

  it('adds "עוד ספקים" only when a vendor has no type', () => {
    const { container } = render(
      <VendorBrowser state={ok([...suppliers, vendor('c', 'ספק גימל', [])])} typeId={null} initialQuery="" />,
    );
    expect(tiles(container).at(-1)?.getAttribute('href')).toBe('/suppliers/types/other');
  });

  it('filters as the visitor types, by type name too, and hides the tiles', () => {
    const { container } = render(<VendorBrowser state={ok()} typeId={null} initialQuery="" />);
    fireEvent.change(within(container).getByRole('searchbox'), { target: { value: 'צלם' } });
    expect(tiles(container)).toHaveLength(0);
    expect(within(container).getByRole('link', { name: 'ספק אלף' })).toBeTruthy();
    expect(within(container).queryByRole('link', { name: 'ספק בית' })).toBeNull();
  });

  it('lists one type, naming the other types of each vendor', () => {
    const view = within(render(<VendorBrowser state={ok()} typeId="t1" initialQuery="" />).container);
    const row = view.getByRole('link', { name: 'ספק אלף' }).closest('li') as HTMLElement;
    expect(row.textContent).toContain('גם ב:');
    expect(row.textContent).toContain('הגברה');
    expect(view.queryByRole('link', { name: 'ספק בית' })).toBeNull();
    expect(view.getByRole('link', { name: 'הוספת ספק לצלמים' }).getAttribute('href')).toBe('/suppliers/new?type=t1');
  });

  it('lists vendors as shared list rows: a monogram each, in the logo colours in turn, the hairline past it', () => {
    const view = within(render(<VendorBrowser state={ok()} typeId="t2" initialQuery="" />).container);
    const first = view.getByRole('link', { name: 'ספק אלף' });
    const list = first.closest('ul') as HTMLElement;
    expect(list.getAttribute('role')).toBe('list');
    expect(list.classList).toContain('[--hairline-inset:calc(28px+2.5rem)]');
    const monograms = within(list).getAllByText(/^ס״/);
    expect(monograms.map((item) => item.classList.contains('bg-sky-soft'))).toEqual([true, false]);
    expect(monograms[1]?.classList).toContain('bg-leaf-soft');
  });

  it('says when nothing matches inside a type and offers the whole list', () => {
    const view = within(render(<VendorBrowser state={ok()} typeId="t1" initialQuery="אין כזה" />).container);
    expect(view.getByText('לא נמצא ספק עבור ״אין כזה״')).toBeTruthy();
    expect(view.getByRole('link', { name: 'חיפוש בכל הסוגים' }).getAttribute('href')).toBe(
      `/suppliers?q=${encodeURIComponent('אין כזה')}`,
    );
  });

  it('has empty and error states', () => {
    const empty = within(render(<VendorBrowser state={ok([])} typeId={null} initialQuery="" />).container);
    expect(empty.getByText('עדיין אין ספקים ברשימה')).toBeTruthy();
    const failed = within(render(<VendorBrowser state={{ kind: 'error' }} typeId={null} initialQuery="" />).container);
    expect(failed.getByText('לא הצלחנו לטעון את רשימת הספקים')).toBeTruthy();
  });
});
