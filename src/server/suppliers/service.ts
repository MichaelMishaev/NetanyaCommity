import { and, asc, desc, eq, notExists, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { Db } from '@/db/client';
import { auditLog, supplier, supplierRevision } from '@/db/schema';
import { nameKey } from '@/lib/name-key';
import type {
  SaveResult,
  Supplier,
  SupplierFields,
  SupplierInput,
  SupplierListItem,
  SupplierRevision,
} from '../contracts';
import { isUniqueViolation } from '../db-error';
import { parseSupplierInput } from './validation';

/** A transaction handle, as passed to `db.transaction`'s callback. */
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

const NAME_KEY_CONSTRAINT = 'supplier_name_key';

/** Postgres `integer`, the type of `supplier.version`. */
const MAX_VERSION = 2_147_483_647;

/** A version the column can hold; anything else cannot match a stored row (and must not reach Postgres). */
function isStorableVersion(value: number): boolean {
  return Number.isInteger(value) && value >= 1 && value <= MAX_VERSION;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Ids come from URLs and forms; a malformed one names no supplier (and must not reach Postgres as a uuid). */
function isUuid(value: string): boolean {
  return UUID.test(value);
}

/** Maps a name_key unique violation to `duplicate`; rethrows if the holder of the key cannot be found. */
async function duplicateResult(db: Db, municipalityId: string, key: string, error: unknown): Promise<SaveResult> {
  const [existing] = await db
    .select({ id: supplier.id, status: supplier.status })
    .from(supplier)
    .where(and(eq(supplier.municipalityId, municipalityId), eq(supplier.nameKey, key)));
  if (!existing) throw error;
  return { ok: false, reason: 'duplicate', existingId: existing.status === 'active' ? existing.id : null };
}

function sameFields(a: SupplierFields, b: SupplierFields): boolean {
  return a.name === b.name && a.address === b.address && a.phone === b.phone;
}

/**
 * Inserts an active supplier and its revision 1 (`create`). Call inside a transaction so both rows land
 * together. Throws the driver's 23505 on `supplier_name_key` for a duplicate.
 */
export async function insertSupplierWithRevision(
  tx: Tx,
  municipalityId: string,
  fields: SupplierFields,
  editorName: string | null,
): Promise<string> {
  const [created] = await tx
    .insert(supplier)
    .values({ municipalityId, ...fields, nameKey: nameKey(fields.name) })
    .returning({ id: supplier.id });
  if (!created) throw new Error('supplier insert returned no row');
  await tx.insert(supplierRevision).values({ supplierId: created.id, revision: 1, action: 'create', ...fields, editorName });
  return created.id;
}

export async function listSuppliers(db: Db, municipalityId: string): Promise<SupplierListItem[]> {
  return db
    .select({ id: supplier.id, name: supplier.name, address: supplier.address, phone: supplier.phone })
    .from(supplier)
    .where(and(eq(supplier.municipalityId, municipalityId), eq(supplier.status, 'active')))
    .orderBy(sql`${supplier.name} COLLATE "he-IL-x-icu"`, asc(supplier.id));
}

/** The active supplier with this id in this municipality, or null. */
export async function getSupplier(db: Db, municipalityId: string, id: string): Promise<Supplier | null> {
  if (!isUuid(id)) return null;
  const [row] = await db
    .select({
      id: supplier.id,
      name: supplier.name,
      address: supplier.address,
      phone: supplier.phone,
      version: supplier.version,
      updatedAt: supplier.updatedAt,
    })
    .from(supplier)
    .where(and(eq(supplier.id, id), eq(supplier.municipalityId, municipalityId), eq(supplier.status, 'active')));
  return row ?? null;
}

/** Every revision of a supplier in this municipality, newest first. */
export async function listSupplierRevisions(
  db: Db,
  municipalityId: string,
  supplierId: string,
): Promise<SupplierRevision[]> {
  if (!isUuid(supplierId)) return [];
  return db
    .select({
      revision: supplierRevision.revision,
      action: supplierRevision.action,
      name: supplierRevision.name,
      address: supplierRevision.address,
      phone: supplierRevision.phone,
      editorName: supplierRevision.editorName,
      createdAt: supplierRevision.createdAt,
    })
    .from(supplierRevision)
    .innerJoin(supplier, eq(supplier.id, supplierRevision.supplierId))
    .where(and(eq(supplierRevision.supplierId, supplierId), eq(supplier.municipalityId, municipalityId)))
    .orderBy(desc(supplierRevision.revision));
}

/** The merge can use only an active vendor's eligible snapshot, without editor metadata. */
export async function getConflictBase(
  db: Db,
  municipalityId: string,
  id: string,
  version: number,
): Promise<SupplierFields | null> {
  if (!isUuid(id) || !isStorableVersion(version)) return null;
  const hidden = alias(supplierRevision, 'hidden_supplier_revision');
  const hiddenSnapshot = db.select({ id: auditLog.id }).from(auditLog)
    .innerJoin(hidden, and(
      eq(hidden.supplierId, auditLog.targetId),
      sql`${hidden.revision} = (${auditLog.after}->>'hiddenRevision')::integer`,
    ))
    .where(and(
      eq(auditLog.municipalityId, municipalityId),
      eq(auditLog.targetType, 'supplier'),
      eq(auditLog.action, 'hide'),
      eq(auditLog.targetId, id),
      eq(hidden.name, supplierRevision.name),
      sql`${hidden.address} IS NOT DISTINCT FROM ${supplierRevision.address}`,
      sql`${hidden.phone} IS NOT DISTINCT FROM ${supplierRevision.phone}`,
    ));
  const [row] = await db.select({
    name: supplierRevision.name, address: supplierRevision.address, phone: supplierRevision.phone,
  }).from(supplierRevision)
    .innerJoin(supplier, eq(supplier.id, supplierRevision.supplierId))
    .where(and(
      eq(supplier.id, id),
      eq(supplier.municipalityId, municipalityId),
      eq(supplier.status, 'active'),
      eq(supplierRevision.revision, version),
      notExists(hiddenSnapshot),
    ));
  return row ?? null;
}

export async function createSupplier(db: Db, municipalityId: string, input: SupplierInput): Promise<SaveResult> {
  const parsed = parseSupplierInput(input);
  if (!parsed.ok) return { ok: false, reason: 'invalid', errors: parsed.errors };

  try {
    const id = await db.transaction((tx) =>
      insertSupplierWithRevision(tx, municipalityId, parsed.fields, parsed.editorName),
    );
    return { ok: true, id, changed: true };
  } catch (error) {
    if (isUniqueViolation(error, NAME_KEY_CONSTRAINT)) {
      return duplicateResult(db, municipalityId, nameKey(parsed.fields.name), error);
    }
    throw error;
  }
}

/**
 * Optimistic update: succeeds only if the stored version still equals `expectedVersion`. The new values and
 * revision n+1 are written in one transaction. Saving the values already stored writes nothing.
 */
export async function updateSupplier(
  db: Db,
  municipalityId: string,
  id: string,
  expectedVersion: number,
  input: SupplierInput,
): Promise<SaveResult> {
  const parsed = parseSupplierInput(input);
  if (!parsed.ok) return { ok: false, reason: 'invalid', errors: parsed.errors };
  const { fields, editorName } = parsed;

  const current = await getSupplier(db, municipalityId, id);
  if (!current) return { ok: false, reason: 'not_found' };
  if (sameFields(current, fields)) return { ok: true, id, changed: false };

  const key = nameKey(fields.name);
  let saved = false;
  // A version the column cannot hold matches no row; it falls through to the conflict below.
  if (isStorableVersion(expectedVersion)) {
    try {
      saved = await db.transaction(async (tx) => {
        const [updated] = await tx
          .update(supplier)
          .set({ ...fields, nameKey: key, version: sql`${supplier.version} + 1`, updatedAt: sql`now()` })
          .where(
            and(
              eq(supplier.id, id),
              eq(supplier.municipalityId, municipalityId),
              eq(supplier.version, expectedVersion),
              eq(supplier.status, 'active'),
            ),
          )
          .returning({ version: supplier.version });
        if (!updated) return false;
        await tx
          .insert(supplierRevision)
          .values({ supplierId: id, revision: updated.version, action: 'update', ...fields, editorName });
        return true;
      });
    } catch (error) {
      if (isUniqueViolation(error, NAME_KEY_CONSTRAINT)) return duplicateResult(db, municipalityId, key, error);
      throw error;
    }
  }
  if (saved) return { ok: true, id, changed: true };

  // Someone saved first (or the supplier left the list): report what is stored now.
  const latest = await getSupplier(db, municipalityId, id);
  return latest ? { ok: false, reason: 'conflict', current: latest } : { ok: false, reason: 'not_found' };
}
