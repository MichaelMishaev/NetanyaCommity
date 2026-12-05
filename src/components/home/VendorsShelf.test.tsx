import { render, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { SupplierCategory, SupplierListItem } from '@/server/contracts';
import { VendorsShelf } from './VendorsShelf';

// Synthetic data only.
const type = (id: string): SupplierCategory => ({ id, name: `סוג ${id}`, icon: 'star', hue: 'sky' });

/** One type per count, named t1, t2… in the order given; each vendor has that one type. */
function directory(counts: number[], untyped = 0) {
  const categories = counts.map((_, i) => type(`t${i + 1}`));
  const ids = [
    ...counts.flatMap((count, i) => Array.from({ length: count }, () => [`t${i + 1}`])),
    ...Array.from({ length: untyped }, () => []),
  ];
  const suppliers: SupplierListItem[] = ids.map((categoryIds, i) => ({
    id: `s${i}`,
    name: `ספק בדיקה ${i}`,
    address: null,
    phone: null,
    note: null,
    categoryIds,
  }));
  return { suppliers, categories };
}

function show(counts: number[], untyped = 0) {
  const { container } = render(<VendorsShelf state={{ kind: 'ok', data: directory(counts, untyped) }} />);
  const view = within(container);
  const tiles = view.queryAllByRole('listitem').map((item) => ({
    text: item.textContent,
    href: within(item).getByRole('link').getAttribute('href'),
  }));
  return { view, tiles };
}

const doors = (view: ReturnType<typeof show>['view']) => [
  view.getByRole('link', { name: 'לכל הספקים' }).getAttribute('href'),
  view.getByRole('link', { name: 'הוספת ספק' }).getAttribute('href'),
];

describe('VendorsShelf', () => {
  it('is a section named "ספקים" with the number of vendors beside the heading', () => {
    const { view } = show([2, 1], 1);
    expect(view.getByRole('region', { name: 'ספקים' }).id).toBe('vendors');
    expect(view.getByRole('heading', { level: 2 }).textContent).toBe('ספקים');
    expect(view.getByText('4').textContent).toBe('סה״כ 4');
  });

  it('shows the five biggest types, biggest first, then one tile for the other types', () => {
    const { view, tiles } = show([1, 7, 2, 6, 3, 5, 4]);
    expect(tiles.map((tile) => tile.href)).toEqual([
      '/suppliers/types/t2',
      '/suppliers/types/t4',
      '/suppliers/types/t6',
      '/suppliers/types/t7',
      '/suppliers/types/t5',
      '/suppliers',
    ]);
    expect(tiles[0]?.text).toBe('סוג t27 ספקים');
    expect(tiles[5]?.text).toBe('עוד 2 סוגים');
    expect(doors(view)).toEqual(['/suppliers', '/suppliers/new']);
  });

  it('shows a sixth type itself rather than a tile for one more', () => {
    const { tiles } = show([6, 5, 4, 3, 2, 1]);
    expect(tiles).toHaveLength(6);
    expect(tiles[5]).toEqual({ text: 'סוג t6ספק אחד', href: '/suppliers/types/t6' });
  });

  it('puts the vendors without a type last, whatever their number, and leaves out empty types', () => {
    const { tiles } = show([1, 0, 2], 9);
    expect(tiles.map((tile) => tile.href)).toEqual([
      '/suppliers/types/t3',
      '/suppliers/types/t1',
      '/suppliers/types/other',
    ]);
  });

  it('with one type only, shows no tiles, and still leads to the list and to adding', () => {
    const { view, tiles } = show([3]);
    expect(tiles).toEqual([]);
    expect(view.queryByText(/מה צריך/)).toBeNull();
    expect(doors(view)).toEqual(['/suppliers', '/suppliers/new']);
  });

  it('with no vendors, says so and shows no count', () => {
    const { view, tiles } = show([]);
    expect(view.getByText('עדיין אין ספקים ברשימה')).toBeTruthy();
    expect(view.queryByText('סה״כ')).toBeNull();
    expect(tiles).toEqual([]);
    expect(doors(view)).toEqual(['/suppliers', '/suppliers/new']);
  });

  it('after a failed read, claims nothing about the list and still leads to it', () => {
    const { container } = render(<VendorsShelf state={{ kind: 'error' }} />);
    const view = within(container);
    expect(view.queryByText('עדיין אין ספקים ברשימה')).toBeNull();
    expect(view.queryByText('סה״כ')).toBeNull();
    expect(view.queryAllByRole('listitem')).toEqual([]);
    expect(doors(view)).toEqual(['/suppliers', '/suppliers/new']);
  });
});
