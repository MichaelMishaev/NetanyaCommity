import { and, desc, eq, sql } from 'drizzle-orm';
import type { Db } from '@/db/client';
import { protocol, protocolRevision, storedFile } from '@/db/schema';
import { databaseErrorInfo, isQueryError } from '../../db-error';
import type { FileInfo } from '../../contracts';
import { lockMunicipality, writeAudit, type AuditValues, type Tx } from '../changes';
import { parseProtocolBody, parseProtocolDate, parseProtocolTitle, type ProtocolErrors } from './validation';

/**
 * The admin's protocols (docs/admin.md §4.3, D-052): each is a title, a day and text, a file, or both, and stands
 * on its own. Everything is scoped to the municipality: any other id is "not found". Nothing is deleted. Each
 * change, its revision and its audit row are written in one transaction, and changes in one municipality run one
 * at a time. Callers check the session first.
 */

const NOT_FOUND = { ok: false, reason: 'not_found' } as const;
const CONFLICT = { ok: false, reason: 'conflict' } as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** `visible` left out: hidden on a new protocol, unchanged on an existing one. No `fileId`: the file stays. */
export type ProtocolInput = {
  title: string;
  /** `YYYY-MM-DD`. */
  date: string;
  body: string | null;
  visible?: boolean | undefined;
  fileId?: string | null | undefined;
};

/** `id` is the protocol's; `version` the one now stored. */
export type ProtocolResult =
  | { ok: true; id: string; version: number; changed: boolean }
  | { ok: false; reason: 'invalid'; errors: ProtocolErrors }
  | { ok: false; reason: 'conflict' }
  | { ok: false; reason: 'not_found' };

/** `date` is `YYYY-MM-DD`. */
export type ProtocolItem = {
  id: string; title: string; date: string; visible: boolean; archived: boolean; version: number; hasFile: boolean;
};
export type ProtocolDetail = ProtocolItem & { body: string | null; file: FileInfo | null };

function readProtocols(db: Db, municipalityId: string, protocolId?: string) {
  return db
    .select({
      id: protocol.id,
      title: protocol.title,
      date: protocol.heldOn,
      visible: protocol.visible,
      status: protocol.status,
      version: protocol.version,
      // A list never reads the text.
      body: protocolId === undefined ? sql<string | null>`NULL` : protocol.body,
      fileId: storedFile.id,
      fileName: storedFile.originalName,
      contentType: storedFile.contentType,
      size: storedFile.size,
    })
    .from(protocol)
    .leftJoin(storedFile, eq(storedFile.id, protocol.fileId))
    .where(and(eq(protocol.municipalityId, municipalityId), protocolId === undefined ? undefined : eq(protocol.id, protocolId)))
    .orderBy(desc(protocol.heldOn), desc(protocol.createdAt), desc(protocol.id));
}

type Row = Awaited<ReturnType<typeof readProtocols>>[number];

function item(row: Row): ProtocolItem {
  return {
    id: row.id,
    title: row.title,
    date: row.date,
    visible: row.visible,
    archived: row.status === 'archived',
    version: row.version,
    hasFile: row.fileId !== null,
  };
}

function fileOf({ fileId, fileName, contentType, size }: Row): FileInfo | null {
  return fileId !== null && fileName !== null && contentType !== null && size !== null
    ? { id: fileId, name: fileName, contentType, size }
    : null;
}

/** Every protocol, the newest day first, without its text. */
export async function listProtocols(db: Db, municipalityId: string): Promise<ProtocolItem[]> {
  return (await readProtocols(db, municipalityId)).map(item);
}

/** One protocol with its text and file; any other id is null. */
export async function getProtocol(db: Db, municipalityId: string, protocolId: string): Promise<ProtocolDetail | null> {
  if (!UUID.test(protocolId)) return null;
  const [row] = await readProtocols(db, municipalityId, protocolId);
  return row ? { ...item(row), body: row.body, file: fileOf(row) } : null;
}

async function findProtocol(db: Db | Tx, municipalityId: string, protocolId: string) {
  if (!UUID.test(protocolId)) return null;
  const [row] = await db
    .select()
    .from(protocol)
    .where(and(eq(protocol.municipalityId, municipalityId), eq(protocol.id, protocolId)));
  return row ?? null;
}

/**
 * Every reason to refuse a save that does not depend on a new file. `protocolId` null: a new protocol, which
 * expects no version.
 */
async function checkSave(
  db: Db | Tx,
  municipalityId: string,
  protocolId: string | null,
  input: ProtocolInput,
  expectedVersion: number | null,
  withFile: boolean,
) {
  const row = protocolId === null ? null : await findProtocol(db, municipalityId, protocolId);
  if (protocolId !== null && !row) return NOT_FOUND;
  if ((row?.version ?? null) !== expectedVersion) return CONFLICT;
  const title = parseProtocolTitle(input.title);
  const date = parseProtocolDate(input.date);
  const body = parseProtocolBody(input.body);
  const errors: ProtocolErrors = {
    ...(title.ok ? {} : title.errors),
    ...(date.ok ? {} : date.errors),
    ...(body.ok ? {} : body.errors),
  };
  if (title.ok && date.ok && body.ok && body.body === null && !withFile && (row?.fileId ?? null) === null) {
    errors.body = 'required';
  }
  if (!title.ok || !date.ok || !body.ok || errors.body) return { ok: false, reason: 'invalid', errors } as const;
  return { ok: true, row, title: title.title, date: date.date, body: body.body } as const;
}

/**
 * What `saveProtocol` would refuse, told before a file is stored, so that a refused save leaves no unused blob.
 * `withFile`: whether a file is about to be attached. `saveProtocol` checks again, under the lock.
 */
export async function refuseProtocolSave(
  db: Db,
  municipalityId: string,
  protocolId: string | null,
  input: ProtocolInput,
  expectedVersion: number | null,
  withFile: boolean,
): Promise<Exclude<ProtocolResult, { ok: true }> | null> {
  const checked = await checkSave(db, municipalityId, protocolId, input, expectedVersion, withFile);
  return checked.ok ? null : checked;
}

type Snapshot = {
  title: string; heldOn: string; body: string | null; fileId: string | null; visible: boolean;
  status: 'active' | 'archived';
};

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
  for (const key of ['title', 'heldOn', 'visible', 'status', 'fileId'] as const) {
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

/** Creates a protocol (`protocolId` and `expectedVersion` null) or updates the version the admin was looking at. */
export async function saveProtocol(
  db: Db,
  municipalityId: string,
  protocolId: string | null,
  input: ProtocolInput,
  expectedVersion: number | null,
): Promise<ProtocolResult> {
  const fileId = input.fileId ?? null;
  return db.transaction(async (tx) => {
    await lockMunicipality(tx, municipalityId);
    const checked = await checkSave(tx, municipalityId, protocolId, input, expectedVersion, fileId !== null);
    if (!checked.ok) return checked;
    const { row, title, date, body } = checked;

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
      title,
      heldOn: date,
      body,
      fileId: fileId?.toLowerCase() ?? row?.fileId ?? null,
      visible: input.visible ?? row?.visible ?? false,
      status: row?.status ?? 'active',
    };

    if (!row) {
      const [created] = await tx
        .insert(protocol)
        .values({ ...next, municipalityId })
        .returning({ id: protocol.id, version: protocol.version });
      if (!created) throw new Error('protocol insert returned no row');
      await record(tx, municipalityId, 'add', created.id, created.version, null, next);
      return { ok: true, id: created.id, version: created.version, changed: true };
    }

    if (
      row.title === next.title && row.heldOn === next.heldOn && row.body === next.body &&
      row.fileId === next.fileId && row.visible === next.visible
    ) {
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
 * Archives the protocol, or restores it with the visibility it had. `expectedVersion` is the version the admin was
 * looking at: once stale, nothing changes. A database error is rethrown without its query parameters, the
 * protocol's text among them, so no message or log can carry them.
 */
export async function setProtocolArchived(
  db: Db,
  municipalityId: string,
  protocolId: string,
  archived: boolean,
  expectedVersion?: number,
): Promise<ProtocolResult> {
  const status = archived ? 'archived' : 'active';
  try {
    return await db.transaction(async (tx): Promise<ProtocolResult> => {
      await lockMunicipality(tx, municipalityId);
      const row = await findProtocol(tx, municipalityId, protocolId);
      if (!row) return NOT_FOUND;
      if (expectedVersion !== undefined && row.version !== expectedVersion) return CONFLICT;
      if (row.status === status) return { ok: true, id: row.id, version: row.version, changed: false };
      const version = row.version + 1;
      await tx
        .update(protocol)
        .set({ status, version, updatedAt: sql`now()` })
        .where(eq(protocol.id, row.id));
      const { title, heldOn, body, fileId, visible } = row;
      await record(tx, municipalityId, archived ? 'archive' : 'restore', row.id, version, row, {
        title,
        heldOn,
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
