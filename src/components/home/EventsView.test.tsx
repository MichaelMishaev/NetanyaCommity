import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { PublicEvent } from '@/server/contracts';
import { EventsView } from './EventsView';

// Synthetic data only.
function make(title: string, date: string, extra: Partial<PublicEvent> = {}): PublicEvent {
  return {
    id: title,
    title,
    date,
    startTime: '18:00',
    place: 'אולם אלון',
    description: null,
    status: 'scheduled',
    past: false,
    ...extra,
  };
}

const TODAY = '2026-12-04';

/** As `listPublicEvents` gives them: soonest first. */
const events: PublicEvent[] = [
  make('אירוע שעבר', '2026-11-17', { past: true }),
  make('ראשון בדצמבר', '2026-12-07', { startTime: '17:15' }),
  make('בוקר כפול', '2026-12-15', { status: 'cancelled' }),
  make('ערב כפול', '2026-12-15', { startTime: '20:00', status: 'changed' }),
  make('בינואר', '2027-01-12'),
];

function section(list: readonly PublicEvent[] = events, today = TODAY) {
  const { container } = render(<EventsView events={list} today={today} />);
  return within(container).getByRole('region', { name: 'אירועים' });
}

const button = (element: HTMLElement, name: RegExp | string) => within(element).getByRole('button', { name });
const shown = (element: HTMLElement) => events.map((e) => e.title).filter((title) => element.textContent?.includes(title));

describe('EventsView', () => {
  it('renders nothing without events', () => {
    const { container } = render(<EventsView events={[]} today={TODAY} />);
    expect(container.innerHTML).toBe('');
  });

  it('renders nothing when every event is cancelled', () => {
    const list = [make('בוטל', '2026-12-10', { status: 'cancelled' })];
    expect(render(<EventsView events={list} today={TODAY} />).container.innerHTML).toBe('');
  });

  it('keeps past events available in the calendar even without upcoming events', () => {
    const element = section([make('אירוע עבר', '2026-12-01', { past: true })]);
    fireEvent.click(button(element, '1 בדצמבר, אירוע אחד'));
    expect(element.textContent).toContain('אירוע עבר');
  });

  it('keeps an event of today', () => {
    const element = section([make('כנס היום', TODAY)]);
    expect(element.textContent).toContain('כנס היום');
  });

  it('is the #events section, with one link to all the events', () => {
    const element = section();
    expect(element.id).toBe('events');
    expect(within(element).getByRole('link', { name: 'לכל האירועים' }).getAttribute('href')).toBe('/events');
    expect(within(element).getAllByRole('link')).toHaveLength(1);
  });

  it('opens on the next event’s month with that day selected and only its events', () => {
    const element = section();
    expect(element.textContent).toContain('דצמבר 2026');
    expect(button(element, /^7 בדצמבר/).getAttribute('aria-pressed')).toBe('true');
    expect(shown(element)).toEqual(['ראשון בדצמבר']);
    for (const text of ['17:15', 'אולם אלון']) expect(element.textContent).toContain(text);
  });

  it('names every day with its number of events, and marks today', () => {
    const element = section();
    expect(button(element, '4 בדצמבר, אין אירועים').getAttribute('aria-current')).toBe('date');
    expect(button(element, '7 בדצמבר, אירוע אחד')).toBeTruthy();
      });

  it('shows the events of the day pressed, changed ones marked and cancelled ones left out', () => {
    const element = section();
    expect(button(element, '15 בדצמבר, אירוע אחד')).toBeTruthy();
    fireEvent.click(button(element, /^15 בדצמבר/));
    expect(shown(element)).toEqual(['ערב כפול']);
    expect(element.textContent).toContain('עודכן');
    expect(element.textContent).not.toContain('בוטל');
    fireEvent.click(button(element, /^8 בדצמבר/));
    expect(shown(element)).toEqual([]);
    expect(element.textContent).toContain('אין אירועים ביום הזה.');
  });

  it('shows nothing about representatives, overlaps or missing values', () => {
    const element = section([make('בלי מקום', '2026-12-07', { place: null })]);
    for (const text of ['נציג', 'חופף', 'undefined', 'null']) expect(element.textContent).not.toContain(text);
  });

  it('moves between months, on to that month’s first event, past ones included', () => {
    const element = section();
    fireEvent.click(button(element, 'החודש הבא'));
    expect(element.textContent).toContain('ינואר 2027');
    expect(shown(element)).toEqual(['בינואר']);
    fireEvent.click(button(element, 'החודש הקודם'));
    fireEvent.click(button(element, 'החודש הקודם'));
    expect(element.textContent).toContain('נובמבר 2026');
    expect(shown(element)).toEqual(['אירוע שעבר']);
  });

  it('stops at the ends of the school year', () => {
    const element = section([make('פתיחה', '2026-09-01')], '2026-09-01');
    expect(button(element, 'החודש הקודם').getAttribute('aria-disabled')).toBe('true');
    for (let i = 0; i < 11; i += 1) fireEvent.click(button(element, 'החודש הבא'));
    expect(element.textContent).toContain('אוגוסט 2027');
    expect(button(element, 'החודש הבא').getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(button(element, 'החודש הבא'));
    expect(element.textContent).toContain('אוגוסט 2027');
  });
});
