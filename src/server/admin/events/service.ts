import { and, eq, sql } from 'drizzle-orm';
import type { Db } from '@/db/client';
import { event } from '@/db/schema';
import { israelParts } from '@/lib/israel-time';
import type { AdminEvent, EventInput, EventResult } from '../../contracts';
import { listPublicEvents } from '../../events';
import { currentYear, lockMunicipality, writeAudit, type AuditValues, type Tx } from '../changes';
import { parseEventInput, type EventFields } from './validation';

/**
 * The admin's events (docs/admin.md §4.2). Everything is scoped to the municipality, and events to its current
 * academic year: any other id is "not found". Nothing is deleted. Each change and its audit row are written in one
 * transaction, and changes in one municipality run one at a time. Callers check the session first.
 */

const NOT_FOUND = { ok: false, reason: 'not_found' } as const;
const OUTSIDE_YEAR = { ok: false, reason: 'invalid', errors: { startsAt: 'outside_year' } } as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The current year's events. The admin sees what the public does. */
export function listAdminEvents(db: Db, municipalityId: string, now: Date): Promise<AdminEvent[]> {
  return listPublicEvents(db, municipalityId, now);
}

/** One event of the current year. */
export async function getAdminEvent(
  db: Db,
  municipalityId: string,
  eventId: string,
  now: Date,
): Promise<AdminEvent | null> {
  // Matched in memory, so a malformed id never reaches the database.
  return (await listAdminEvents(db, municipalityId, now)).find((entry) => entry.id === eventId) ?? null;
}

/** Runs one change, alone in its municipality. */
function change(db: Db, municipalityId: string, run: (tx: Tx) => Promise<EventResult>): Promise<EventResult> {
  return db.transaction(async (tx) => {
    await lockMunicipality(tx, municipalityId);
    return run(tx);
  });
}

/** The database's error code, from the error or the one it wraps; nothing else of either is safe to repeat. */
function databaseCode(error: unknown): string {
  for (let at = error; at instanceof Error; at = at.cause) {
    if ('code' in at && typeof at.code === 'string' && /^[A-Z0-9_]{1,40}$/.test(at.code)) return at.code;
  }
  return 'unknown';
}

/**
 * `change` for an event. A failed query quotes its parameters, and the database may quote the row: both can hold
 * an old contact. So what is thrown on is a new error with the database's code alone, and no cause.
 */
function changeEvent(db: Db, municipalityId: string, run: (tx: Tx) => Promise<EventResult>): Promise<EventResult> {
  return change(db, municipalityId, run).catch((error: unknown) => {
    throw new Error(`event write failed (database code ${databaseCode(error)})`);
  });
}

function auditEvent(
  tx: Tx,
  municipalityId: string,
  action: 'add' | 'update' | 'cancel' | 'restore',
  targetId: string,
  before: AuditValues | null,
  after: AuditValues,
): Promise<void> {
  return writeAudit(tx, { municipalityId, action: `event.${action}`, targetType: 'event', targetId, before, after });
}

/** Whether the date in Israel is within the year. ISO dates compare as text. */
function inYear(startsAt: Date, year: { startsOn: string; endsOn: string }): boolean {
  const { date } = israelParts(startsAt);
  return date >= year.startsOn && date <= year.endsOn;
}

/** An event's values as the audit log keeps them. */
/** Takes a stored row too, whose place may still be null (saved before D-043). */
function auditable({ title, startsAt, place, description }: Omit<EventFields, 'place'> & { place: string | null }): AuditValues {
  return { title, startsAt: startsAt.toISOString(), place, description };
}

export async function addEvent(db: Db, municipalityId: string, input: EventInput): Promise<EventResult> {
  const parsed = parseEventInput(input);
  if (!parsed.ok) return { ok: false, reason: 'invalid', errors: parsed.errors };
  const { fields } = parsed;

  return changeEvent(db, municipalityId, async (tx) => {
    const year = await currentYear(tx, municipalityId);
    if (!year) return NOT_FOUND;
    if (!inYear(fields.startsAt, year)) return OUTSIDE_YEAR;

    const [created] = await tx
      .insert(event)
      .values({ ...fields, municipalityId, academicYearId: year.id })
      .returning({ id: event.id, status: event.status });
    if (!created) throw new Error('event insert returned no row');
    await auditEvent(tx, municipalityId, 'add', created.id, null, { ...auditable(fields), status: created.status });
    return { ok: true, id: created.id, changed: true };
  });
}

/** The event of this municipality's current year, as stored, and that year. */
async function findEvent(tx: Tx, municipalityId: string, eventId: string) {
  if (!UUID.test(eventId)) return null;
  const year = await currentYear(tx, municipalityId);
  if (!year) return null;
  const [found] = await tx
    .select()
    .from(event)
    .where(and(eq(event.municipalityId, municipalityId), eq(event.academicYearId, year.id), eq(event.id, eventId)));
  return found ? { row: found, year } : null;
}

export async function updateEvent(
  db: Db,
  municipalityId: string,
  eventId: string,
  input: EventInput,
): Promise<EventResult> {
  const parsed = parseEventInput(input);
  if (!parsed.ok) return { ok: false, reason: 'invalid', errors: parsed.errors };
  const { fields } = parsed;

  return changeEvent(db, municipalityId, async (tx) => {
    const found = await findEvent(tx, municipalityId, eventId);
    if (!found) return NOT_FOUND;
    const { row, year } = found;
    if (!inYear(fields.startsAt, year)) return OUTSIDE_YEAR;

    const old = auditable(row);
    const next = auditable(fields);
    const changed = Object.keys(next).filter((key) => old[key] !== next[key]);
    // An end time from before D-040 is cleared: it could contradict a new start, and no screen shows it.
    const endCleared = row.endsAt !== null;
    if (changed.length === 0 && !endCleared) return { ok: true, id: row.id, changed: false };

    // A new time or place is news to those who planned to come; a cancelled event stays cancelled.
    const moved = changed.some((key) => key === 'startsAt' || key === 'place');
    const status = moved && row.status !== 'cancelled' ? 'changed' : row.status;
    await tx
      .update(event)
      .set({ ...fields, endsAt: null, status, updatedAt: sql`now()` })
      .where(eq(event.id, row.id));

    const before: AuditValues = Object.fromEntries(changed.map((key) => [key, old[key] ?? null]));
    const after: AuditValues = Object.fromEntries(changed.map((key) => [key, next[key] ?? null]));
    if (row.endsAt !== null) {
      before.endsAt = row.endsAt.toISOString();
      after.endsAt = null;
    }
    if (status !== row.status) {
      before.status = row.status;
      after.status = status;
    }
    await auditEvent(tx, municipalityId, 'update', row.id, before, after);
    return { ok: true, id: row.id, changed: true };
  });
}

/** Cancels an event, or takes a cancellation back, which leaves it marked as changed. */
export async function setEventCancelled(
  db: Db,
  municipalityId: string,
  eventId: string,
  cancelled: boolean,
): Promise<EventResult> {
  return changeEvent(db, municipalityId, async (tx) => {
    const found = await findEvent(tx, municipalityId, eventId);
    if (!found) return NOT_FOUND;
    const { row } = found;
    if ((row.status === 'cancelled') === cancelled) return { ok: true, id: row.id, changed: false };
    const status = cancelled ? 'cancelled' : 'changed';
    await tx.update(event).set({ status, updatedAt: sql`now()` }).where(eq(event.id, row.id));
    await auditEvent(
      tx,
      municipalityId,
      cancelled ? 'cancel' : 'restore',
      row.id,
      { status: row.status },
      { status },
    );
    return { ok: true, id: row.id, changed: true };
  });
}
