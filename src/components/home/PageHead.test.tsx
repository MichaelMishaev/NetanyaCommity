import { render, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PageHead } from './PageHead';

// Synthetic data only.
describe('PageHead', () => {
  it('reads the organisation, the city and the school year as one plain line', () => {
    const { container } = render(<PageHead municipalityName="עיר בדיקה" yearLabel="תשפ״ז" />);
    const view = within(container);
    expect(view.getByRole('heading', { level: 1 }).textContent).toBe('הנהגת ההורים');

    const line = view.getByText((_, element) => element?.tagName === 'P' && element.textContent.startsWith('ועד ההורים העירוני'));
    expect(line.textContent).toBe('ועד ההורים העירוני · עיר בדיקה · שנת תשפ״ז');
    // The year is text, not a control and not a capsule.
    expect(within(line).queryAllByRole('button')).toHaveLength(0);
    expect(line.querySelector('.rounded-full')).toBeNull();
  });

  it('leaves out the city and the year when they are unknown', () => {
    const { container } = render(<PageHead municipalityName={null} yearLabel={null} />);
    const line = within(container).getByText('ועד ההורים העירוני');
    expect(line.textContent).toBe('ועד ההורים העירוני');
  });

  it('has shortcuts only to the topics with data, in page order: הנהגה, תקנון and ספקים', () => {
    const { container } = render(<PageHead municipalityName="עיר בדיקה" yearLabel="תשפ״ז" />);
    const nav = within(container).getByRole('navigation', { name: 'קפיצה לנושא' });
    const links = within(nav).getAllByRole('link');
    expect(links.map((link) => link.textContent)).toEqual(['הנהגה', 'תקנון', 'ספקים']);
    expect(links.map((link) => link.getAttribute('href'))).toEqual(['#leadership', '#bylaws', '/suppliers']);
  });
});
