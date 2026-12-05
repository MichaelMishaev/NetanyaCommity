import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Leadership } from '@/server/contracts';
import { LeadershipView } from './LeadershipView';

// Synthetic data only.
const leadership: Leadership = {
  committeeName: 'הנהגת בדיקה',
  academicYearLabel: 'תשפ״ז',
  members: [
    { id: 'm1', fullName: 'נועה בדיקה', positionTitle: 'יו״ר לדוגמה' },
    { id: 'm2', fullName: 'יואב ניסיון', positionTitle: 'מזכיר לדוגמה' },
    { id: 'm3', fullName: 'רות טסט', positionTitle: 'סגנית לדוגמה' },
  ],
};

describe('LeadershipView', () => {
  it('ok: shows the committee name, a count, and each name and position in order', () => {
    const { container } = render(<LeadershipView state={{ kind: 'ok', leadership }} />);
    const view = within(container);

    // The count is shown, but beside the heading: the heading and the section are named by the title alone.
    const heading = view.getByRole('heading', { level: 2, name: 'הנהגת בדיקה' });
    expect(heading.textContent).toBe('הנהגת בדיקה');
    expect(view.getByRole('region', { name: 'הנהגת בדיקה' })).toBeTruthy();
    // A screen reader hears "סה״כ 3" (the prefix is visually hidden).
    const count = view.getByText('3');
    expect(count.textContent).toBe('סה״כ 3');
    expect(count.closest('h2')).toBeNull();

    const rows = view.getAllByRole('listitem');
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringContaining('נועה בדיקה'),
      expect.stringContaining('יואב ניסיון'),
      expect.stringContaining('רות טסט'),
    ]);
    rows.forEach((row, i) => {
      const member = leadership.members[i];
      expect(member).toBeDefined();
      expect(within(row).getByText(member?.fullName ?? '')).toBeTruthy();
      expect(within(row).getByText(member?.positionTitle ?? '')).toBeTruthy();
    });
    // Rows are not links yet: there is no person page.
    expect(view.queryAllByRole('link')).toHaveLength(0);
  });

  it('ok: the first member has the medallion with initials, and the card carries the emblem, all decorative (D-049)', () => {
    const { container } = render(<LeadershipView state={{ kind: 'ok', leadership }} />);
    const [first, ...others] = within(container).getAllByRole('listitem');

    expect(first?.querySelector('[data-medal][aria-hidden="true"]')?.textContent).toBe('נ״ב');
    expect(first?.querySelector('[data-role="chair"]')).not.toBeNull();
    expect(container.querySelector('svg[data-emblem]')?.getAttribute('aria-hidden')).toBe('true');
    for (const row of others) expect(row.querySelector('[data-medal]')).toBeNull();
  });

  it('ok: every other member has a decorative shield with the icon of their role (D-049)', () => {
    const { container } = render(<LeadershipView state={{ kind: 'ok', leadership }} />);
    const [, ...others] = within(container).getAllByRole('listitem');

    expect(others.map((row) => row.querySelector('[data-role]')?.getAttribute('data-role'))).toEqual(['secretary', 'member']);
    for (const row of others) expect(row.querySelector('[data-role]')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('ok: up to three members after the first stand one to a row; from four, two, and an odd count ends with three on a row', () => {
    const withMembers = (total: number): Leadership => ({
      ...leadership,
      members: Array.from({ length: total }, (_, i) => ({ id: `m${i}`, fullName: `חבר ${i}`, positionTitle: 'תפקיד לדוגמה' })),
    });
    // The share of the row each member after the first takes: of six columns, 3 is a half and 2 a third.
    const layout = (total: number) => {
      const { container, unmount } = render(<LeadershipView state={{ kind: 'ok', leadership: withMembers(total) }} />);
      const [first, ...others] = within(container).getAllByRole('listitem');
      const result = {
        sixColumns: container.querySelector('ul')?.classList.contains('grid-cols-6'),
        chairSpans: first?.classList.contains('col-span-full'),
        spans: others.map((row) => (row.classList.contains('col-span-2') ? 2 : row.classList.contains('col-span-3') ? 3 : null)),
      };
      unmount();
      return result;
    };

    expect(layout(4)).toEqual({ sixColumns: false, chairSpans: false, spans: [null, null, null] });
    expect(layout(5)).toEqual({ sixColumns: true, chairSpans: true, spans: [3, 3, 3, 3] });
    expect(layout(6)).toEqual({ sixColumns: true, chairSpans: true, spans: [3, 3, 2, 2, 2] });
    expect(layout(8)).toEqual({ sixColumns: true, chairSpans: true, spans: [3, 3, 3, 3, 2, 2, 2] });
  });

  it('ok: the members never fade while scrolling, so every name is readable at all times (D-033)', () => {
    const { container } = render(<LeadershipView state={{ kind: 'ok', leadership }} />);
    expect(container.querySelector('.rise-rows, .rise')).toBeNull();
  });

  it('empty: says no members were entered, with no count', () => {
    const { container } = render(<LeadershipView state={{ kind: 'empty' }} />);
    const view = within(container);

    expect(view.getByText('עדיין לא הוזנו חברי ההנהגה')).toBeTruthy();
    expect(view.getByRole('heading', { level: 2 }).textContent).not.toMatch(/\d/);
    expect(view.queryByText(/סה״כ/)).toBeNull();
    expect(view.queryAllByRole('listitem')).toHaveLength(0);
  });

  it('error: says loading failed and offers "טעינה מחדש", which retries', () => {
    const onRetry = vi.fn();
    const { container } = render(<LeadershipView state={{ kind: 'error' }} onRetry={onRetry} />);
    const view = within(container);

    expect(view.getByText('לא הצלחנו לטעון את חברי ההנהגה')).toBeTruthy();
    expect(view.getByText('בדקו את החיבור ונסו שוב.')).toBeTruthy();
    const retry = view.getByRole('button', { name: 'טעינה מחדש' });
    fireEvent.click(retry);
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('keeps the #leadership anchor in every state', () => {
    for (const state of [{ kind: 'ok', leadership }, { kind: 'empty' }, { kind: 'error' }] as const) {
      const { container, unmount } = render(<LeadershipView state={state} />);
      expect(container.querySelector('section#leadership')).not.toBeNull();
      unmount();
    }
  });
});
