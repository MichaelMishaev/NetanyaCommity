import { and, asc, eq } from 'drizzle-orm';
import type { Db } from '@/db/client';
import { academicYear, event } from '@/db/schema';
import { israelParts } from '@/lib/israel-time';
import type { PublicEvent } from './contracts';

/**
 * The public read of events, scoped to the municipality and its current academic year. Nothing here selects an
 * event's old contact (D-040).
 */

/** The current year's events by start, cancelled ones included. */
export async function listPublicEvents(db: Db, municipalityId: string, now: Date): Promise<PublicEvent[]> {
  const rows = await db
    .select({
      id: event.id,
      title: event.title,
      startsAt: event.startsAt,
      place: event.place,
      description: event.description,
      status: event.status,
    })
    .from(event)
    .innerJoin(academicYear, eq(academicYear.id, event.academicYearId))
    .where(and(eq(event.municipalityId, municipalityId), eq(academicYear.isCurrent, true)))
    .orderBy(asc(event.startsAt), asc(event.id));

  const today = israelParts(now).date;
  return rows.map(({ startsAt, ...row }) => {
    const { date, time } = israelParts(startsAt);
    // With no end time there is no telling when it is over, so it stays until its day in Israel is.
    return { ...row, date, startTime: time, past: date < today };
  });
}
