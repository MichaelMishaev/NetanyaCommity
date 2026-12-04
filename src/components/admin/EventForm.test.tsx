import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { EventForm } from './EventForm';

// The short event form (D-040). Synthetic data only.
vi.mock('server-only', () => ({}));
vi.mock('@/server/admin/events/actions', () => ({ addEventAction: vi.fn(), updateEventAction: vi.fn() }));

const YEAR = { startsOn: '2098-09-01', endsOn: '2099-08-31' };
const ID = '77000000-0000-4000-8000-000000000051';

/** Every field a person fills, in the order of the form. */
const controls = (container: HTMLElement) =>
  [...container.querySelectorAll<HTMLInputElement>('input:not([type="hidden"]), select, textarea')];

const field = (label: string) => screen.getByLabelText(label, { selector: 'input, textarea' }) as HTMLInputElement;

describe('EventForm', () => {
  it('has exactly the title, one date-and-time field, the place and the description', () => {
    const { container } = render(<EventForm year={YEAR} />);

    expect(controls(container).map((control) => control.name)).toEqual(['title', 'startsAt', 'place', 'description']);
    expect(field('כותרת').name).toBe('title');
    expect(field('מועד').name).toBe('startsAt');
    expect(field('מועד').type).toBe('datetime-local');
    expect(field('מקום').name).toBe('place');
    expect(field('מקום').type).toBe('text');
    expect(field('תיאור').name).toBe('description');
    expect(field('תיאור').tagName).toBe('TEXTAREA');
    expect(container.querySelector('select')).toBeNull();
    expect(screen.getByRole('button', { name: 'שמירה' }).getAttribute('type')).toBe('submit');
    for (const text of ['סוג', 'סיום', 'בית ספר', 'איש קשר', 'נציג']) expect(container.textContent).not.toContain(text);
  });

  // A date alone is no valid bound for datetime-local: the browser would ignore it.
  it('bounds the date and time by the whole current year', () => {
    render(<EventForm year={YEAR} />);

    expect(field('מועד').getAttribute('min')).toMatch(/^2098-09-01T00:00(:00)?$/);
    expect(field('מועד').getAttribute('max')).toMatch(/^2099-08-31T23:59(:59)?$/);
  });

  it('starts empty and sends no event id when adding', () => {
    const { container } = render(<EventForm year={YEAR} />);

    expect(controls(container).map((control) => control.value)).toEqual(['', '', '', '']);
    expect(container.querySelector('input[name="eventId"]')).toBeNull();
  });

  it("shows the event's values and sends its id when editing", () => {
    const values = {
      title: 'מפגש לבדיקה',
      startsAt: '2099-01-05T18:00',
      place: 'אולם לבדיקה',
      description: 'תיאור לבדיקה',
    };
    const { container } = render(<EventForm year={YEAR} editing={{ id: ID, values }} />);

    expect(controls(container).map((control) => control.value)).toEqual([
      values.title,
      values.startsAt,
      values.place,
      values.description,
    ]);
    expect(container.querySelector<HTMLInputElement>('input[type="hidden"][name="eventId"]')?.value).toBe(ID);
  });
});
