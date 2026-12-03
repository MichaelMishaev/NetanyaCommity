const FORMATTER = new Intl.DateTimeFormat('he-IL', {
  timeZone: 'Asia/Jerusalem',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/**
 * `02.12.2026, 12:30`: Israel time, 24-hour clock (design.md §9). A comma, not a dot, between date and time,
 * so a `·` can follow it ("02.12.2026, 12:30 · דנה").
 */
export function formatDateTimeIL(date: Date): string {
  const parts = Object.fromEntries(FORMATTER.formatToParts(date).map((part) => [part.type, part.value]));
  return `${parts.day}.${parts.month}.${parts.year}, ${parts.hour}:${parts.minute}`;
}

// en-CA writes a date as YYYY-MM-DD.
const ISO_DAY_IN_ISRAEL = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' });

/** The date in Israel at this instant, `YYYY-MM-DD`. */
export function todayInIsrael(now: Date): string {
  return ISO_DAY_IN_ISRAEL.format(now);
}
