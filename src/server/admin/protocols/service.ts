import { and, desc, eq, sql } from 'drizzle-orm';
import type { Db } from '@/db/client';
import { academicYear, event, protocol, protocolRevision, storedFile } from '@/db/schema';
import { israelParts } from '@/lib/israel-time';
import { databaseErrorInfo, isQueryError } from '../../db-error';
import type { FileInfo } from '../../contracts';
import { lockMunicipality, writeAudit, type AuditValues, type Tx } from '../changes';
import { parseProtocolBody, type ProtocolErrors } from './validation';

/**
 * The admin's meeting protocols (docs/admin.md §4.3). Every event can have one, so each is a "meeting" here (D-039).
 * Everything is scoped to the municipality: any other id is "not found". Nothing is deleted. Each change, its
 * revision and its audit row are written in one transaction, and changes in one municipality run one at a time.
 * Callers check the session first.
 */

const NOT_FOUND = { ok: false, reason: 'not_found' } as const;
const CONFLICT = { ok: false, reason: 'conflict' } as const;
const CANCELLED = { ok: false, reason: 'cancelled' } as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** `visible` left out: hidden on a new protocol, unchanged on an existing one. No `fileId`: the file stays. */
export type ProtocolInput = { body: string | null; visible?: boolean | undefined; fileId?: string | null | undefined };

/** `id` is the protocol's; `version` the one now stored. */
export type ProtocolResult =
  | { ok: true; id: string; version: number; changed: boolean }
  | { ok: false; reason: 'invalid'; errors: ProtocolErrors }
  | { ok: false; reason: 'conflict' }
  | { ok: false; reason: 'cancelled' }
  | { ok: false; reason: 'not_found' };

export type MeetingProtocol = {
  id: string; visible: boolean; archived: boolean; version: number; hasFile: boolean;
};
/**
 * `date` is `YYYY-MM-DD` and `startTime` `HH:MM`, in Israel; `yearLabel` names the meeting's academic year.
 * `missing`: a past meeting without an active protocol.
 */
export type Meeting = {
  eventId: string; title: string; yearLabel: string; date: string; startTime: string; past: boolean;
  cancelled: boolean; protocol: MeetingProtocol | null; missing: boolean;
};
export type MeetingDetail = Meeting & { body: string | null; file: FileInfo | null };

/**
 * The events: the current year's first, then the other years', newest year first; within a year the newest first.
 * With `eventId` only that event, and its protocol's text, which a list never reads.
 */
function readMeetings(db: Db, municipalityId: string, eventId?: string) {
  return db
    .select({
      eventId: event.id,
      title: event.title,
      yearLabel: academicYear.label,
      currentYear: academicYear.isCurrent,
      startsAt: event.startsAt,
      eventStatus: event.status,
      protocolId: protocol.id,
      visible: protocol.visible,
      status: protocol.status,
      version: protocol.version,
      body: eventId === undefined ? sql<string | null>`NULL` : protocol.body,
      fileId: storedFile.id,
      fileName: storedFile.originalName,
      contentType: storedFile.contentType,
      size: storedFile.size,
    })
    .from(event)
    .innerJoin(academicYear, eq(academicYear.id, event.academicYearId))
    .leftJoin(protocol, eq(protocol.eventId, event.id))
    .leftJoin(storedFile, eq(storedFile.id, protocol.fileId))
    .where(and(eq(event.municipalityId, municipalityId), eventId === undefined ? undefined : eq(event.id, eventId)))
    .orderBy(desc(academicYear.isCurrent), desc(academicYear.startsOn), desc(event.startsAt), desc(event.id));
}

type MeetingRow = Awaited<ReturnType<typeof readMeetings>>[number];

function fileOf({ fileId, fileName, contentType, size }: MeetingRow): FileInfo | null {
  return fileId !== null && fileName !== null && contentType !== null && size !== null
    ? { id: fileId, name: fileName, contentType, size }
    : null;
}

function meeting(row: MeetingRow, now: Date): Meeting {
  const { date, time } = israelParts(row.startsAt);
  // The public list's rule: there is no end time, so its day in Israel decides (D-040).
  const past = date < israelParts(now).date;
  const cancelled = row.eventStatus === 'cancelled';
  const found =
    row.protocolId !== null && row.visible !== null && row.status !== null && row.version !== null
      ? {
          id: row.protocolId,
          visible: row.visible,
          archived: row.status === 'archived',
          version: row.version,
          hasFile: row.fileId !== null,
        }
      : null;
  return {
    eventId: row.eventId,
    title: row.title,
    yearLabel: row.yearLabel,
    date,
    startTime: time,
    past,
    cancelled,
    protocol: found,
    missing: past && !cancelled && (found === null || found.archived),
  };
}

/**
 * The current year's meetings, and other years' meetings that have a protocol or are missing one: current year
 * first, newest meeting first, without their text.
 */
export async function listMeetings(db: Db, municipalityId: string, now: Date): Promise<Meeting[]> {
  const rows = await readMeetings(db, municipalityId);
  return rows.flatMap((row) => {
    const found = meeting(row, now);
    return row.currentYear || found.protocol !== null || found.missing ? [found] : [];
  });
}

/**
 * One meeting of any year, with its protocol's text and file: last year's last meetings still need theirs, and a
 * published protocol must stay within the admin's reach.
 */
export async function getMeeting(
  db: Db,
  municipalityId: string,
  eventId: string,
  now: Date,
): Promise<MeetingDetail | null> {
  if (!UUID.test(eventId)) return null;
  const [row] = await readMeetings(db, municipalityId, eventId);
  return row ? { ...meeting(row, now), body: row.body, file: fileOf(row) } : null;
}

/** The event and its protocol, if it has one. */
async function findMeeting(db: Db | Tx, municipalityId: string, eventId: string) {
  if (!UUID.test(eventId)) return null;
  const [found] = await db
    .select({ id: event.id, status: event.status })
    .from(event)
    .where(and(eq(event.municipalityId, municipalityId), eq(event.id, eventId)));
  if (!found) return null;
  const [row] = await db.select().from(protocol).where(eq(protocol.eventId, found.id));
  return { event: found, protocol: row ?? null };
}

/** Every reason to refuse a save that does not depend on a new file. */
async function checkSave(
  db: Db | Tx,
  municipalityId: string,
  eventId: string,
  input: ProtocolInput,
  expectedVersion: number | null,
  withFile: boolean,
) {
  const found = await findMeeting(db, municipalityId, eventId);
  if (!found) return NOT_FOUND;
  if (found.event.status === 'cancelled') return CANCELLED;
  const row = found.protocol;
  if ((row?.version ?? null) !== expectedVersion) return CONFLICT;
  const parsed = parseProtocolBody(input.body);
  if (!parsed.ok) return { ok: false, reason: 'invalid', errors: parsed.errors } as const;
  if (parsed.body === null && !withFile && (row?.fileId ?? null) === null) {
    return { ok: false, reason: 'invalid', errors: { body: 'required' } } as const;
  }
  return { ok: true, eventId: found.event.id, row, body: parsed.body } as const;
}

/**
 * What `saveProtocol` would refuse, told before a file is stored, so that a refused save leaves no unused blob.
 * `withFile`: whether a file is about to be attached. `saveProtocol` checks again, under the lock.
 */
export async function refuseProtocolSave(
  db: Db,
  municipalityId: string,
  eventId: string,
  input: ProtocolInput,
  expectedVersion: number | null,
  withFile: boolean,
): Promise<Exclude<ProtocolResult, { ok: true }> | null> {
  const checked = await checkSave(db, municipalityId, eventId, input, expectedVersion, withFile);
  return checked.ok ? null : checked;
}

type Snapshot = { body: string | null; fileId: string | null; visible: boolean; status: 'active' | 'archived' };

/**
 * The revision and the audit row of one change. The text is never in the audit log: only that it changed.
 * `before` is null for a new protocol.
 */
async function record(
  tx: Tx,
  municipalityId: string,
  action: 'add' | 'update' | 'archive' | 'restore',
  protocolId: string,
  revision: number,
  before: Snapshot | null,
  after: Snapshot,
): Promise<void> {
  await tx.insert(protocolRevision).values({ protocolId, revision, ...after });
  const old: AuditValues = {};
  const next: AuditValues = {};
  for (const key of ['visible', 'status', 'fileId'] as const) {
    if (before && before[key] === after[key]) continue;
    if (before) old[key] = before[key];
    next[key] = after[key];
  }
  if ((before?.body ?? null) !== after.body) next.bodyChanged = true;
  await writeAudit(tx, {
    municipalityId,
    action: `protocol.${action}`,
    targetType: 'protocol',
    targetId: protocolId,
    before: before ? old : null,
    after: next,
  });
}

/** Creates the meeting's protocol (`expectedVersion` null) or updates the version the admin was looking at. */
export async function saveProtocol(
  db: Db,
  municipalityId: string,
  eventId: string,
  input: ProtocolInput,
  expectedVersion: number | null,
): Promise<ProtocolResult> {
  const fileId = input.fileId ?? null;
  return db.transaction(async (tx) => {
    await lockMunicipality(tx, municipalityId);
    const checked = await checkSave(tx, municipalityId, eventId, input, expectedVersion, fileId !== null);
    if (!checked.ok) return checked;
    const { row, body } = checked;

    if (fileId !== null) {
      const [file] = UUID.test(fileId)
        ? await tx
            .select({ id: storedFile.id })
            .from(storedFile)
            .where(and(eq(storedFile.municipalityId, municipalityId), eq(storedFile.id, fileId)))
        : [];
      if (!file) return { ok: false, reason: 'invalid', errors: { file: 'invalid_choice' } };
    }

    const next: Snapshot = {
      body,
      fileId: fileId?.toLowerCase() ?? row?.fileId ?? null,
      visible: input.visible ?? row?.visible ?? false,
      status: row?.status ?? 'active',
    };

    if (!row) {
      const [created] = await tx
        .insert(protocol)
        .values({ ...next, municipalityId, eventId: checked.eventId })
        .returning({ id: protocol.id, version: protocol.version });
      if (!created) throw new Error('protocol insert returned no row');
      await record(tx, municipalityId, 'add', created.id, created.version, null, next);
      return { ok: true, id: created.id, version: created.version, changed: true };
    }

    if (row.body === next.body && row.fileId === next.fileId && row.visible === next.visible) {
      return { ok: true, id: row.id, version: row.version, changed: false };
    }
    const version = row.version + 1;
    await tx
      .update(protocol)
      .set({ ...next, version, updatedAt: sql`now()` })
      .where(eq(protocol.id, row.id));
    await record(tx, municipalityId, 'update', row.id, version, row, next);
    return { ok: true, id: row.id, version, changed: true };
  });
}

/**
 * Archives the meeting's protocol, or restores it with the visibility it had. A cancelled meeting's too.
 * `expectedVersion` is the version the admin was looking at: once stale, nothing changes. A database error is
 * rethrown without its query parameters, the protocol's text among them, so no message or log can carry them.
 */
export async function setProtocolArchived(
  db: Db,
  municipalityId: string,
  eventId: string,
  archived: boolean,
  expectedVersion?: number,
): Promise<ProtocolResult> {
  const status = archived ? 'archived' : 'active';
  try {
    return await db.transaction(async (tx): Promise<ProtocolResult> => {
      await lockMunicipality(tx, municipalityId);
      const row = (await findMeeting(tx, municipalityId, eventId))?.protocol;
      if (!row) return NOT_FOUND;
      if (expectedVersion !== undefined && row.version !== expectedVersion) return CONFLICT;
      if (row.status === status) return { ok: true, id: row.id, version: row.version, changed: false };
      const version = row.version + 1;
      await tx
        .update(protocol)
        .set({ status, version, updatedAt: sql`now()` })
        .where(eq(protocol.id, row.id));
      const { body, fileId, visible } = row;
      await record(tx, municipalityId, archived ? 'archive' : 'restore', row.id, version, row, {
        body,
        fileId,
        visible,
        status,
      });
      return { ok: true, id: row.id, version, changed: true };
    });
  } catch (error) {
    if (!isQueryError(error)) throw error;
    // No `cause`: the original quotes the parameters.
    throw new Error(`database query failed: ${databaseErrorInfo(error)?.code ?? 'unknown'}`);
  }
}
