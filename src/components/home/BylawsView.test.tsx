import { render, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BYLAWS_SOURCE } from '@/content/bylaws';
import { BylawsView } from './BylawsView';

describe('BylawsView (the bylaws on the home, D-020, D-041)', () => {
  it('is a section named "תקנון ועד עירוני" at the #bylaws anchor', () => {
    const { container } = render(<BylawsView />);
    const section = within(container).getByRole('region', { name: 'תקנון ועד עירוני' });
    expect(section.id).toBe('bylaws');
    expect(within(section).getByRole('heading', { level: 2 }).textContent).toBe('תקנון ועד עירוני');
  });

  it('has exactly two rows, each one link: read it, download it', () => {
    const { container } = render(<BylawsView />);
    const view = within(container);
    expect(view.getAllByRole('listitem')).toHaveLength(2);
    expect(view.getAllByRole('link')).toHaveLength(2);
    // The numbers and the chapter list left the home (D-041).
    expect(container.querySelector('dl')).toBeNull();
  });

  it('the first row names the document and opens the full text on /bylaws', () => {
    const { container } = render(<BylawsView />);
    const read = within(container).getByRole('link', { name: /קריאת התקנון המלא/ });
    expect(read.getAttribute('href')).toBe('/bylaws');
    expect(read.getAttribute('target')).toBeNull();
    expect(read.textContent).toContain(BYLAWS_SOURCE.title);
  });

  it('the second row opens the original PDF in a new tab, and says so', () => {
    const { container } = render(<BylawsView />);
    const download = within(container).getByRole('link', { name: /הורדת התקנון/ });
    expect(download.getAttribute('href')).toBe(BYLAWS_SOURCE.pdfUrl);
    expect(download.getAttribute('target')).toBe('_blank');
    expect(download.getAttribute('rel')).toBe('noopener noreferrer');
    expect(download.textContent).toContain('קובץ PDF, נפתח בלשונית חדשה');
  });
});
