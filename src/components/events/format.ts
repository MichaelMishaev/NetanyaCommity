// An event's `date` is already the calendar day in Israel. Reading it as UTC noon and formatting in UTC keeps
// that day whatever the server's time zone is.
const MONTH = new Intl.DateTimeFormat('he-IL', { month: 'short', timeZone: 'UTC' });
const WEEKDAY = new Intl.DateTimeFormat('he-IL', { weekday: 'long', timeZone: 'UTC' });
const FULL = new Intl.DateTimeFormat('he-IL', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

/** The parts of a `YYYY-MM-DD` day that an event row writes. */
export function dayParts(date: string): { day: number; month: string; weekday: string; full: string } {
  const noon = new Date(`${date}T12:00:00Z`);
  return { day: noon.getUTCDate(), month: MONTH.format(noon), weekday: WEEKDAY.format(noon), full: FULL.format(noon) };
}

const MONTH_TITLE = new Intl.DateTimeFormat('he-IL', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const DAY_MONTH = new Intl.DateTimeFormat('he-IL', { day: 'numeric', month: 'long', timeZone: 'UTC' });

/** "דצמבר 2026" for a `YYYY-MM` month. */
export function monthTitle(month: string): string {
  return MONTH_TITLE.format(new Date(`${month}-01T12:00:00Z`));
}

/** "7 בדצמבר" for a `YYYY-MM-DD` day. */
export function dayAndMonth(date: string): string {
  return DAY_MONTH.format(new Date(`${date}T12:00:00Z`));
}
