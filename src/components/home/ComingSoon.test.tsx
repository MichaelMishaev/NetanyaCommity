import { render, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ComingSoon } from './ComingSoon';

describe('ComingSoon ("בקרוב באתר", D-018)', () => {
  it('is one section titled "בקרוב באתר" with the three topics without data, in order', () => {
    const { container } = render(<ComingSoon />);
    const view = within(container);

    const section = view.getByRole('region', { name: 'בקרוב באתר' });
    expect(within(section).getByRole('heading', { level: 2 }).textContent).toBe('בקרוב באתר');

    const rows = within(section).getAllByRole('listitem');
    expect(rows.map((row) => row.textContent)).toEqual([
      'בתי ספר ונציגיםיופיעו כאן אחרי הבחירות',
      'אירועיםלוחות האירועים לפי סוג יופיעו כאן',
      'רכישות קבוצתיותרכישות משותפות יופיעו כאן כשייפתחו',
    ]);
  });

  it("keeps each old section's anchor on its row, so old links still land", () => {
    const { container } = render(<ComingSoon />);
    const rows = within(container).getAllByRole('listitem');
    expect(rows.map((row) => row.id)).toEqual(['schools', 'events', 'purchase']);
  });

  it('no longer lists the bylaws: they have their own section since their text was added (D-020)', () => {
    const { container } = render(<ComingSoon />);
    expect(container.querySelector('#bylaws')).toBeNull();
    expect(within(container).queryByText('תקנון ועד עירוני')).toBeNull();
  });

  it('rows are not links and show no chevron and no check mark', () => {
    const { container } = render(<ComingSoon />);
    expect(within(container).queryAllByRole('link')).toHaveLength(0);
    for (const row of within(container).getAllByRole('listitem')) {
      // Only the category square's icon: no chevron, no check.
      expect(row.querySelectorAll('svg')).toHaveLength(1);
      expect(row.querySelector('svg path')?.getAttribute('d')).not.toBe('M20 6 9 17l-5-5');
    }
  });
});
