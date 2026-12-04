/** Wall-clock time in Israel and UTC instants, both ways. The offset follows the zone's rules, DST included. */

const PARTS = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Jerusalem',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** The date (`YYYY-MM-DD`) and time (`HH:MM`) a clock in Israel shows at this instant. */
export function israelParts(instant: Date): { date: string; time: string } {
  const parts = Object.fromEntries(PARTS.formatToParts(instant).map((part) => [part.type, part.value]));
  return { date: `${parts.year?.padStart(4, '0')}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;
// Israel's summer and winter offsets from UTC, in hours. Summer first: it gives the earlier instant.
const OFFSETS = [3, 2];
const HOUR_MS = 3_600_000;

/**
 * The instant at which a clock in Israel shows this date and time. Null for a date or time that is not real,
 * including a time the spring change skips; a time the autumn change repeats is the earlier of the two.
 */
export function israelToUtc(date: string, time: string): Date | null {
  const day = DATE.exec(date);
  const clock = TIME.exec(time);
  if (!day || !clock || day[1] === '0000') return null;
  // Not Date.UTC, which reads the years 0-99 as 1900-1999.
  const wall = new Date(0);
  wall.setUTCFullYear(Number(day[1]), Number(day[2]) - 1, Number(day[3]));
  wall.setUTCHours(Number(clock[1]), Number(clock[2]));
  for (const offset of OFFSETS) {
    const instant = new Date(wall.getTime() - offset * HOUR_MS);
    // An unreal date rolls over (30 February), so it never reads back as written; nor does a skipped time.
    const shown = israelParts(instant);
    if (shown.date === date && shown.time === time) return instant;
  }
  return null;
}
