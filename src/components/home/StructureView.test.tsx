import { render, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StructureView } from './StructureView';

describe('StructureView ("מהכיתה ועד העיר", D-020)', () => {
  it('is a section named "מהכיתה ועד העיר" at the #structure anchor, and says it is a summary', () => {
    const { container } = render(<StructureView />);
    const section = within(container).getByRole('region', { name: 'מהכיתה ועד העיר' });
    expect(section.id).toBe('structure');
    expect(within(section).getByText(/זהו תקציר/)).toBeTruthy();
  });

  it('lists the five institutions from the class to the city, each with where it sits', () => {
    const { container } = render(<StructureView />);
    const steps = within(container).getAllByRole('listitem');
    expect(steps.map((step) => step.querySelector('b')?.textContent)).toEqual([
      'ועד הורים כיתתי',
      'מועצת הורים מוסדית',
      'ועד הורים מוסדי',
      'מועצת ההורים העירונית',
      'ועד ההורים העירוני',
    ]);
    const levels = ['בכיתה', 'בבית הספר', 'בבית הספר', 'בעיר', 'בעיר'];
    steps.forEach((step, index) => expect(within(step).getByText(levels[index] ?? '')).toBeTruthy());
  });

  it('is an ordered list, so the order is not carried by the drawn numbers alone', () => {
    const { container } = render(<StructureView />);
    expect(container.querySelector('ol')).not.toBeNull();
    // The drawn numbers and the line are decoration.
    for (const step of within(container).getAllByRole('listitem')) {
      expect(step.querySelector('[aria-hidden="true"]')).not.toBeNull();
    }
  });

  it('links to the two chapters it summarises', () => {
    const { container } = render(<StructureView />);
    const links = within(container).getAllByRole('link');
    expect(links.map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['מוסדות המועצה בתוך בית הספר', '/bylaws#bylaws-school-institutions'],
      ['מועצת ההורים העירונית', '/bylaws#bylaws-city-council'],
    ]);
  });
});
