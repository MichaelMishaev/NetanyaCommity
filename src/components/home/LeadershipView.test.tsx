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

  it('ok: the first member has the crest monogram; every other member a small soft monogram, all decorative (D-036)', () => {
    const { container } = render(<LeadershipView state={{ kind: 'ok', leadership }} />);
    const [first, ...others] = within(container).getAllByRole('listitem');

    const crest = first?.querySelector('[aria-hidden="true"].rounded-full');
    expect(crest?.textContent).toBe('נ״ב');
    expect(crest?.classList).toContain('shadow-crest');
    expect(crest?.classList).toContain('size-[2.75rem]');

    for (const row of others) {
      const monograms = row.querySelectorAll('[aria-hidden="true"].rounded-full');
      expect(monograms).toHaveLength(1);
      expect(monograms[0]?.classList).toContain('size-[2rem]');
      expect(monograms[0]?.classList).not.toContain('shadow-crest');
    }
  });

  it('ok: the members after the first sit two to a row; a lone last one takes the whole row', () => {
    // Three members: the first is featured, then two tiles share a row.
    const three = render(<LeadershipView state={{ kind: 'ok', leadership }} />);
    const [lead, ...pair] = within(three.container).getAllByRole('listitem');
    expect(three.container.querySelector('ul')?.classList).toContain('grid-cols-2');
    expect(lead?.classList).toContain('col-span-full');
    for (const row of pair) expect(row.classList).not.toContain('col-span-full');
    three.unmount();

    // Four members: the third tile is alone on its row, so it spans both columns.
    const four = { ...leadership, members: [...leadership.members, { id: 'm4', fullName: 'דנה דוגמה', positionTitle: 'חברה לדוגמה' }] };
    const { container } = render(<LeadershipView state={{ kind: 'ok', leadership: four }} />);
    const rows = within(container).getAllByRole('listitem');
    expect(rows.map((row) => row.classList.contains('col-span-full'))).toEqual([true, false, false, true]);
  });

  it('ok: the members never fade while scrolling, so every name is readable at all times (D-033)', () => {
    const { container } = render(<LeadershipView state={{ kind: 'ok', leadership }} />);
    expect(container.querySelector('.rise-rows')).toBeNull();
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
