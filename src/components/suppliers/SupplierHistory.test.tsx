import { render, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { SupplierRevision } from '@/server/contracts';
import { SupplierHistory } from './SupplierHistory';

// Synthetic data only.
const when = new Date('2026-12-02T10:30:00Z');
const revisions: SupplierRevision[] = [
  { revision: 3, action: 'update', name: 'ספק', address: null, phone: '09-1111111', editorName: 'Dana', createdAt: when, note: null, categoryIds: [] },
  { revision: 2, action: 'update', name: 'ספק', address: 'Herzl 7', phone: '09-1111111', editorName: null, createdAt: when, note: null, categoryIds: [] },
  { revision: 1, action: 'create', name: 'ספק', address: 'Herzl 5', phone: '09-2222222', editorName: 'בודק', createdAt: when, note: null, categoryIds: [] },
];

function entries(container: HTMLElement): HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>('ol > li')];
}

describe('SupplierHistory', () => {
  it('has one entry per revision, newest first, announced as a list', () => {
    const { container } = render(<SupplierHistory revisions={revisions} />);
    expect(entries(container)).toHaveLength(3);
    expect(container.querySelector('ol')?.getAttribute('role')).toBe('list');
  });

  it('leads an update with the change: field, before struck through, arrow, after', () => {
    const { container } = render(<SupplierHistory revisions={revisions} />);
    const second = entries(container)[1] as HTMLElement;
    expect(second.textContent).toContain('כתובת: Herzl 5 ← Herzl 7');
    expect(second.textContent).toContain('טלפון: 09-2222222 ← 09-1111111');
    expect(second.firstElementChild?.textContent).toContain('כתובת: Herzl 5 ← Herzl 7');

    const before = second.querySelector('del');
    const after = second.querySelector('ins');
    expect(before?.textContent).toBe('Herzl 5');
    expect(before?.className).toContain('text-label-3');
    expect(after?.textContent).toBe('Herzl 7');
    expect(after?.className).toContain('font-semibold');
  });

  it('shows a cleared value as a dash, not struck through or blank', () => {
    const { container } = render(<SupplierHistory revisions={revisions} />);
    const newest = entries(container)[0] as HTMLElement;
    expect(newest.textContent).toContain('כתובת: Herzl 7 ← —');
    expect(newest.querySelector('ins')).toBeNull();
  });

  it('ends each entry with a footnote line: date and time, then the editor or "ללא שם"', () => {
    const { container } = render(<SupplierHistory revisions={revisions} />);
    const [newest, middle, oldest] = entries(container) as [HTMLElement, HTMLElement, HTMLElement];
    expect(newest.lastElementChild?.textContent).toBe('02.12.2026, 12:30 · Dana');
    expect(middle.lastElementChild?.textContent).toBe('02.12.2026, 12:30 · ללא שם');
    expect(oldest.lastElementChild?.textContent).toBe('02.12.2026, 12:30 · בודק');
    expect(newest.lastElementChild?.className).toContain('text-footnote');
    expect(newest.textContent).not.toMatch(/גרסה/);
  });

  it('isolates the editor name, so a Latin name cannot move the dot', () => {
    const { container } = render(<SupplierHistory revisions={revisions} />);
    const footnote = (entries(container)[0] as HTMLElement).lastElementChild as HTMLElement;
    expect(within(footnote).getByText('Dana').tagName).toBe('BDI');
  });

  it('writes the creation as "נוסף לרשימה" with its values, without arrows', () => {
    const { container } = render(<SupplierHistory revisions={revisions} />);
    const oldest = entries(container)[2] as HTMLElement;
    expect(oldest.firstElementChild?.textContent).toBe('נוסף לרשימה');
    expect(oldest.textContent).toContain('שם: ספק');
    expect(oldest.textContent).toContain('כתובת: Herzl 5');
    expect(oldest.textContent).toContain('טלפון: 09-2222222');
    expect(oldest.textContent).not.toContain('←');
    expect(oldest.querySelector('del')).toBeNull();
  });

  it('isolates every value, so Latin text cannot reverse the arrow, and keeps phones left-to-right', () => {
    const { container } = render(<SupplierHistory revisions={revisions} />);
    const bdis = [...container.querySelectorAll('bdi')];
    expect(bdis.map((el) => el.textContent)).toEqual(expect.arrayContaining(['Herzl 5', 'Herzl 7']));
    expect(bdis.find((el) => el.textContent === '09-1111111')?.getAttribute('dir')).toBe('ltr');
    expect(bdis.find((el) => el.textContent === 'Herzl 7')?.getAttribute('dir')).toBeNull();
  });
});
