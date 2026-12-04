import { render, within } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { PublicEvent } from '@/server/contracts';
import { EventsView } from './EventsView';

// jsdom has neither; an animation may ask for them.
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
function make(title: string, date: string, extra: Partial<PublicEvent> = {}): PublicEvent {
  return {
    id: title,
    title,
    date,
    startTime: '18:00',
    place: null,
    description: null,
    status: 'scheduled',
    past: false,
    ...extra,
  };
}

/** As `listPublicEvents` gives them: soonest first. */
const events: PublicEvent[] = [
  make('אירוע שעבר', '2020-01-05', { past: true }),
  make('ראשון בתור', '2099-01-05', { startTime: '17:15', place: 'אולם אלון' }),
  make('שני בתור', '2099-02-06', { status: 'cancelled' }),
  make('שלישי בתור', '2099-03-07'),
  make('רביעי בתור', '2099-04-08'),
];

function section(list: readonly PublicEvent[] = events) {
  const { container } = render(<EventsView events={list} />);
  return within(container).getByRole('region', { name: 'אירועים' });
}

/** The list items that are events: each holds one event's title. */
const rowsOf = (element: HTMLElement) =>
  within(element)
    .queryAllByRole('listitem')
    .filter((row) => events.some((entry) => row.textContent?.includes(entry.title)));

describe('EventsView', () => {
  it('renders nothing without events', () => {
    const { container } = render(<EventsView events={[]} />);
    expect(container.innerHTML).toBe('');
  });

  it('is the #events section, with one link to all the events and none to a type', () => {
    const element = section();
    expect(element.id).toBe('events');
    expect(within(element).getByRole('link', { name: 'לכל האירועים' }).getAttribute('href')).toBe('/events');
    expect(within(element).getAllByRole('link')).toHaveLength(1);
    expect(element.querySelector('a[href^="/events/"]')).toBeNull();
    expect(element.textContent).not.toContain('לוחות');
  });

  it('shows the next three upcoming events, soonest first, and no past one', () => {
    const element = section();
    const rows = rowsOf(element);
    expect(rows).toHaveLength(3);
    for (const [index, title] of ['ראשון בתור', 'שני בתור', 'שלישי בתור'].entries()) {
      expect(rows[index]?.textContent).toContain(title);
    }
    expect(element.textContent).not.toContain('אירוע שעבר');
    expect(element.textContent).not.toContain('רביעי בתור');
    expect(element.textContent).not.toContain('אין אירועים קרובים.');
  });

  it('gives each event its date, time, title and place, and marks a cancelled or updated one', () => {
    const [first, second, third] = rowsOf(section([...events.slice(0, 3), make('שלישי בתור', '2099-03-07', { status: 'changed' })]));
    expect(first?.querySelector('time[datetime^="2099-01-05T17:15"]')).not.toBeNull();
    for (const text of ['17:15', 'אולם אלון']) expect(first?.textContent).toContain(text);
    expect(first?.textContent).not.toContain('בוטל');

    expect(second?.querySelector('time[datetime^="2099-02-06"]')).not.toBeNull();
    for (const text of ['18:00', 'בוטל']) expect(second?.textContent).toContain(text);

    expect(third?.textContent).toContain('עודכן');
    expect(third?.textContent).not.toContain('בוטל');
  });

  it('shows nothing about representatives, overlaps or missing values', () => {
    const element = section();
    for (const text of ['נציג', 'חופף', 'undefined', 'null']) expect(element.textContent).not.toContain(text);
  });

  it('says so when no event is upcoming, and stays a section', () => {
    const element = section([events[0] as PublicEvent]);
    expect(element.textContent).toContain('אין אירועים קרובים.');
    expect(element.textContent).not.toContain('אירוע שעבר');
    expect(within(element).getByRole('link', { name: 'לכל האירועים' })).toBeTruthy();
  });
});
