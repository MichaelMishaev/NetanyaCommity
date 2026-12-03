import { render, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BYLAWS_CHAPTERS, BYLAWS_SOURCE } from '@/content/bylaws';
import { BylawsView } from './BylawsView';

describe('BylawsView (the bylaws on the home, D-020)', () => {
  it('is a section named "תקנון ועד עירוני" at the #bylaws anchor', () => {
    const { container } = render(<BylawsView />);
    const section = within(container).getByRole('region', { name: 'תקנון ועד עירוני' });
    expect(section.id).toBe('bylaws');
    expect(within(section).getByRole('heading', { level: 2 }).textContent).toBe('תקנון ועד עירוני');
  });

  it('names the document and whose it is', () => {
    const { container } = render(<BylawsView />);
    const view = within(container);
    expect(view.getByText(BYLAWS_SOURCE.title)).toBeTruthy();
    expect(view.getByText('התקנון של מועצת ההורים העירונית בנתניה')).toBeTruthy();
  });

  it('shows four numbers, each with what it counts, and the chapters they come from', () => {
    const { container } = render(<BylawsView />);
    const terms = Array.from(container.querySelectorAll('dl > div')).map((group) => [
      group.querySelector('dd')?.textContent,
      group.querySelector('dt')?.textContent,
    ]);
    expect(terms).toEqual([
      ['15', 'חברים בוועד ההורים העירוני'],
      ['2', 'שנות כהונה לוועד העירוני'],
      ['1', 'נציג מכל בית ספר במועצת ההורים העירונית'],
      ['3', 'חודשים מתחילת שנת הלימודים לסיום הבחירות העירוניות'],
    ]);
    expect(within(container).getByText('מתוך הפרקים ״מועצת ההורים העירונית״ ו״בחירות״ בתקנון.')).toBeTruthy();
  });

  it('lists every chapter in order as a link into the full text, with its number of clauses', () => {
    const { container } = render(<BylawsView />);
    const rows = within(container).getAllByRole('listitem');
    expect(rows).toHaveLength(BYLAWS_CHAPTERS.length);
    rows.forEach((row, index) => {
      const chapter = BYLAWS_CHAPTERS[index];
      const link = within(row).getByRole('link');
      expect(link.getAttribute('href')).toBe(`/bylaws#bylaws-${chapter?.id ?? ''}`);
      expect(within(row).getByText(chapter?.title ?? '')).toBeTruthy();
    });
    expect(rows[0]?.textContent).toContain('18 סעיפים');
    expect(rows[2]?.textContent).toContain('27 סעיפים');
  });

  it('links to the full text from its header', () => {
    const { container } = render(<BylawsView />);
    const link = within(container).getByRole('link', { name: 'התקנון המלא' });
    expect(link.getAttribute('href')).toBe('/bylaws');
  });

  it('says where the copy came from and links to the original, which opens in a new tab', () => {
    const { container } = render(<BylawsView />);
    const view = within(container);
    expect(view.getByText('העתק נוח לקריאה, מתוך אתר בית ספר בארי נתניה.')).toBeTruthy();
    const original = view.getByRole('link', { name: /המסמך המקורי \(PDF\)/ });
    expect(original.getAttribute('href')).toBe(BYLAWS_SOURCE.pdfUrl);
    expect(original.getAttribute('target')).toBe('_blank');
    expect(original.getAttribute('rel')).toBe('noopener noreferrer');
    // A screen reader is told the link leaves for a new tab.
    expect(original.textContent).toContain('נפתח בלשונית חדשה');
  });
});
