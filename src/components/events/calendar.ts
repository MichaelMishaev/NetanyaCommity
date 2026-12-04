/**
 * The home calendar's dates, with no clock and no time zone of its own: days are `YYYY-MM-DD` and months `YYYY-MM`,
 * as an event's `date` already is the day in Israel.
 */

type Dated = { date: string; status: string; past: boolean };

const monthOf = (date: string): string => date.slice(0, 7);

/** Months counted from year 0, so that stepping over a year's end is plain addition. */
const toNumber = (month: string): number => Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1;
const toMonth = (value: number): string => `${Math.floor(value / 12)}-${String((value % 12) + 1).padStart(2, '0')}`;

/** The month as a grid from Sunday: `null` for the empty cells before the 1st, then every day. */
export function monthCells(month: string): (string | null)[] {
  const year = Number(month.slice(0, 4));
  const index = Number(month.slice(5, 7)) - 1;
  const lead = new Date(Date.UTC(year, index, 1)).getUTCDay();
  const length = new Date(Date.UTC(year, index + 1, 0)).getUTCDate();
  return [
    ...Array<null>(lead).fill(null),
    ...Array.from({ length }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`),
  ];
}

/** September to August of the school year `today` is in, widened to reach any event outside it. */
export function calendarMonths(today: string, events: readonly Dated[]): string[] {
  const current = toNumber(monthOf(today));
  // September is month 8 counted from January's 0.
  const september = current - (((current % 12) - 8 + 12) % 12);
  const numbers = [september, september + 11, ...events.map((event) => toNumber(monthOf(event.date)))];
  const first = Math.min(...numbers);
  return Array.from({ length: Math.max(...numbers) - first + 1 }, (_, i) => toMonth(first + i));
}

/** The soonest event that is still on. `events` is soonest first. */
export function nextEvent<T extends Dated>(events: readonly T[]): T | undefined {
  return events.find((event) => !event.past && event.status !== 'cancelled');
}

/**
 * The day the calendar opens on: today if it has an event, else the next event's day, else today. A cancelled event
 * counts here, so that a visitor sees it is off; `nextEvent` skips it only for the marker.
 */
export function initialDay(today: string, events: readonly Dated[]): string {
  if (events.some((event) => event.date === today)) return today;
  return events.find((event) => !event.past)?.date ?? today;
}

/** The day selected on arriving at a month: its first with an event, else the 1st. */
export function dayInMonth(month: string, events: readonly Dated[]): string {
  return events.find((event) => monthOf(event.date) === month)?.date ?? `${month}-01`;
}
