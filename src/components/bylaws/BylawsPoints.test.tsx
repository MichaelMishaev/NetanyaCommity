import { render, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { BylawsPoint } from '@/content/bylaws';
import { BylawsPoints } from './BylawsPoints';

// Synthetic clauses only.
const points: BylawsPoint[] = [
  { marker: '1.', text: 'סעיף ראשון לדוגמה.' },
  {
    marker: '2.',
    text: '',
    children: [
      { marker: 'א.', text: 'סעיף משנה לדוגמה.' },
      { text: 'פסקת המשך בלי סימון.' },
    ],
  },
  { lead: 'הבהרה:', text: 'שורה עם פתיח.' },
];

describe('BylawsPoints', () => {
  it('writes each clause with its marker, in order', () => {
    const { container } = render(<BylawsPoints points={points} />);
    const top = container.querySelector('ol');
    const items = Array.from(top?.children ?? []);
    expect(items).toHaveLength(3);
    expect(items[0]?.textContent).toBe('1.סעיף ראשון לדוגמה.');
    expect(items[2]?.textContent).toBe('הבהרה: שורה עם פתיח.');
  });

  it('nests sub-clauses in their own list under their clause', () => {
    const { container } = render(<BylawsPoints points={points} />);
    const second = container.querySelector('ol')?.children[1] as HTMLElement;
    const nested = within(second).getByRole('list');
    const rows = within(nested).getAllByRole('listitem');
    expect(rows.map((row) => row.textContent)).toEqual(['א.סעיף משנה לדוגמה.', 'פסקת המשך בלי סימון.']);
  });

  it('a clause that only heads its sub-clauses has no empty paragraph', () => {
    const { container } = render(<BylawsPoints points={points} />);
    for (const paragraph of Array.from(container.querySelectorAll('p'))) {
      expect(paragraph.textContent).not.toBe('');
    }
    // Four paragraphs for five points: the heading-only clause has none.
    expect(container.querySelectorAll('p')).toHaveLength(4);
  });

  it('shows a lead-in in bold before its text', () => {
    const { container } = render(<BylawsPoints points={points} />);
    expect(container.querySelector('strong')?.textContent).toBe('הבהרה: ');
  });
});
