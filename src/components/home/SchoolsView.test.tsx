import { render, within } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { PublicSchool } from '@/server/contracts';
import { SchoolsView } from './SchoolsView';

// jsdom has neither; the animation may ask for them.
beforeAll(() => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  }));
  class Observer {
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return [];
    }
  }
  vi.stubGlobal('IntersectionObserver', Observer);
  vi.stubGlobal('ResizeObserver', Observer);
});

// Synthetic data only.
const schools: PublicSchool[] = [
  { id: 's1', name: 'בית ספר אלון לבדיקה', chair: { fullName: 'נועה בדיקה', positionTitle: 'יו״ר ועד ההורים' } },
  { id: 's2', name: 'בית ספר ברוש לבדיקה', chair: null },
  { id: 's3', name: 'בית ספר גפן לבדיקה', chair: { fullName: 'יואב ניסיון', positionTitle: 'יו״ר משותף לבדיקה' } },
];

/** `many` schools, so that an animation that only starts for a long list is covered too. */
const many: PublicSchool[] = Array.from({ length: 24 }, (_, i) => ({
  id: `m${i}`,
  name: `בית ספר מספר ${i} לבדיקה`,
  chair: i % 2 === 0 ? { fullName: `הורה מספר ${i} לבדיקה`, positionTitle: 'יו״ר ועד ההורים' } : null,
}));

/** The list items a screen reader meets: not aria-hidden (the role query), and not inert. */
const rowsOf = (section: HTMLElement) =>
  within(section)
    .getAllByRole('listitem')
    .filter((row) => row.closest('[inert]') === null);

describe('SchoolsView', () => {
  it('renders nothing for an empty list', () => {
    const { container } = render(<SchoolsView schools={[]} />);
    expect(container.innerHTML).toBe('');
  });

  it('is the #schools section, titled "בתי ספר ונציגים", with the count', () => {
    const { container } = render(<SchoolsView schools={schools} />);
    const section = within(container).getByRole('region', { name: /^בתי ספר ונציגים/ });
    expect(section.id).toBe('schools');
    expect(within(section).getByRole('heading', { name: /^בתי ספר ונציגים/ })).toBeTruthy();
    expect(within(section).getByText('3', { selector: ':not(li *)' })).toBeTruthy();
  });

  it('has one list item per school: its name, and "position: name" or that no chairperson is recorded yet', () => {
    const { container } = render(<SchoolsView schools={schools} />);
    const rows = rowsOf(within(container).getByRole('region', { name: /^בתי ספר ונציגים/ }));
    expect(rows).toHaveLength(3);
    const lines = ['יו״ר ועד ההורים: נועה בדיקה', 'עדיין לא עודכן יו״ר', 'יו״ר משותף לבדיקה: יואב ניסיון'];
    schools.forEach((school, i) => {
      const row = rows.find((candidate) => candidate.textContent?.includes(school.name));
      expect(row, school.name).toBeDefined();
      expect(row?.textContent).toContain(lines[i]);
    });
  });

  it.each([
    ['a short list', schools],
    ['a long list', many],
    ['a single school', schools.slice(0, 1)],
  ])('names each school exactly once in the accessibility tree: %s', (_label, list) => {
    const { container } = render(<SchoolsView schools={list} />);
    const section = within(container).getByRole('region', { name: /^בתי ספר ונציגים/ });
    expect(rowsOf(section)).toHaveLength(list.length);

    // Outside the list items too: any copy drawn for the animation is hidden from assistive technology.
    const exposed = section.cloneNode(true) as HTMLElement;
    for (const hidden of exposed.querySelectorAll('[aria-hidden="true"], [inert], [hidden]')) hidden.remove();
    for (const school of list) {
      expect(exposed.textContent?.split(school.name).length, school.name).toBe(2);
    }
  });

  it('has no links: there are no school pages yet', () => {
    const { container } = render(<SchoolsView schools={schools} />);
    expect(within(container).queryAllByRole('link')).toHaveLength(0);
  });
});
