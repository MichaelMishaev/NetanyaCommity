import { describe, expect, it } from 'vitest';
import { calendarMonths, dayInMonth, initialDay, monthCells, nextEvent } from './calendar';

// Synthetic data only.
const on = (date: string, status: 'scheduled' | 'cancelled' = 'scheduled', past = false) => ({
  id: `${date}-${status}`,
  date,
  status,
  past,
});

describe('monthCells', () => {
  it('starts the week on Sunday and has every day of the month', () => {
    // 1 December 2026 is a Tuesday: two empty cells.
    const cells = monthCells('2026-12');
    expect(cells.slice(0, 3)).toEqual([null, null, '2026-12-01']);
    expect(cells).toHaveLength(33);
    expect(cells.at(-1)).toBe('2026-12-31');
  });

  it('knows a leap February', () => {
    expect(monthCells('2028-02').at(-1)).toBe('2028-02-29');
  });
});

describe('calendarMonths', () => {
  it('is September to August of the school year of today', () => {
    for (const today of ['2026-09-01', '2026-12-04', '2027-08-31']) {
      const months = calendarMonths(today, []);
      expect(months).toHaveLength(12);
      expect([months[0], months.at(-1)]).toEqual(['2026-09', '2027-08']);
    }
  });

  it('reaches an event outside that year, so none is unreachable', () => {
    const months = calendarMonths('2026-12-04', [on('2026-07-10'), on('2027-10-02')]);
    expect([months[0], months.at(-1)]).toEqual(['2026-07', '2027-10']);
    expect(months).toHaveLength(16);
  });
});

describe('the selected day', () => {
  const events = [on('2026-11-17', 'scheduled', true), on('2026-12-07', 'cancelled'), on('2026-12-15')];

  it('opens on the soonest coming event even when cancelled, and marks the soonest that is on', () => {
    expect(initialDay('2026-12-04', events)).toBe('2026-12-07');
    expect(nextEvent(events)?.date).toBe('2026-12-15');
  });

  it('opens on today when today has an event, even a cancelled one', () => {
    expect(initialDay('2026-12-07', events)).toBe('2026-12-07');
  });

  it('opens on today when nothing is coming', () => {
    expect(initialDay('2027-03-01', [on('2026-11-17', 'scheduled', true)])).toBe('2027-03-01');
  });

  it('takes a month’s first day with an event, else its first day', () => {
    expect(dayInMonth('2026-12', events)).toBe('2026-12-07');
    expect(dayInMonth('2027-01', events)).toBe('2027-01-01');
  });
});
