import { and, asc, desc, eq, notExists, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { Db } from '@/db/client';
import { auditLog, supplier, supplierCategory, supplierCategoryLink, supplierRevision } from '@/db/schema';
import { nameKey } from '@/lib/name-key';
import type {
  SaveResult,
  Supplier,
  SupplierDetails,
  SupplierInput,
  SupplierListItem,
  SupplierRevision,
} from '../contracts';
import { isUniqueViolation } from '../db-error';
import { ensureCategory, listAllCategories, listCategories } from './categories';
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

/** The stored form of a set of type ids: de-duplicated and sorted ascending. */
export function sortedIds(ids: readonly string[]): string[] {
  return [...new Set(ids)].sort();
}

export function sameDetails(a: SupplierDetails, b: SupplierDetails): boolean {
  return (
    a.name === b.name &&
    a.address === b.address &&
    a.phone === b.phone &&
    a.note === b.note &&
    sortedIds(a.categoryIds).join() === sortedIds(b.categoryIds).join()
  );
}

/** `ids` in the order of `ordered`; an id that is not there goes last. */
function inTypeOrder(ids: readonly string[], ordered: readonly { id: string }[]): string[] {
  const position = new Map(ordered.map((type, index) => [type.id, index]));
  return [...ids].sort((a, b) => (position.get(a) ?? ordered.length) - (position.get(b) ?? ordered.length));
}

/** Replaces a vendor's type links. */
export async function replaceCategoryLinks(
  tx: Tx,
  municipalityId: string,
  supplierId: string,
  categoryIds: readonly string[],
): Promise<void> {
  await tx
    .delete(supplierCategoryLink)
    .where(and(eq(supplierCategoryLink.supplierId, supplierId), eq(supplierCategoryLink.municipalityId, municipalityId)));
  const ids = sortedIds(categoryIds);
  if (ids.length === 0) return;
  await tx.insert(supplierCategoryLink).values(ids.map((categoryId) => ({ supplierId, categoryId, municipalityId })));
}

/**
 * Inserts an active supplier, its type links and its revision 1 (`create`). Call inside a transaction so they
 * land together. Throws the driver's 23505 on `supplier_name_key` for a duplicate.
 */
export async function insertSupplierWithRevision(
  tx: Tx,
  municipalityId: string,
  details: SupplierDetails,
  editorName: string | null,
): Promise<string> {
  const { categoryIds, ...fields } = details;
  const [created] = await tx
    .insert(supplier)
    .values({ municipalityId, ...fields, nameKey: nameKey(fields.name) })
    .returning({ id: supplier.id });
  if (!created) throw new Error('supplier insert returned no row');
  await replaceCategoryLinks(tx, municipalityId, created.id, categoryIds);
  await tx.insert(supplierRevision).values({
    supplierId: created.id, revision: 1, action: 'create', ...fields, categoryIds: sortedIds(categoryIds), editorName,
  });
  return created.id;
}

const currentFields = {
  id: supplier.id,
  name: supplier.name,
  address: supplier.address,
  phone: supplier.phone,
  note: supplier.note,
};

/** Each vendor's active type ids, in the types' order: one query for all of them. */
async function activeTypesBySupplier(db: Db, municipalityId: string, supplierId?: string): Promise<Map<string, string[]>> {
  const links = await db
    .select({ supplierId: supplierCategoryLink.supplierId, categoryId: supplierCategoryLink.categoryId })
    .from(supplierCategoryLink)
    .innerJoin(supplierCategory, eq(supplierCategory.id, supplierCategoryLink.categoryId))
    .where(and(
      eq(supplierCategoryLink.municipalityId, municipalityId),
      eq(supplierCategory.status, 'active'),
      supplierId === undefined ? undefined : eq(supplierCategoryLink.supplierId, supplierId),
    ))
    .orderBy(asc(supplierCategory.sortOrder), sql`${supplierCategory.name} COLLATE "he-IL-x-icu"`, asc(supplierCategory.id));
  const bySupplier = new Map<string, string[]>();
  for (const link of links) {
    const ids = bySupplier.get(link.supplierId);
    if (ids) ids.push(link.categoryId);
    else bySupplier.set(link.supplierId, [link.categoryId]);
  }
  return bySupplier;
}

export async function listSuppliers(db: Db, municipalityId: string): Promise<SupplierListItem[]> {
  const rows = await db
    .select(currentFields)
    .from(supplier)
    .where(and(eq(supplier.municipalityId, municipalityId), eq(supplier.status, 'active')))
    .orderBy(sql`${supplier.name} COLLATE "he-IL-x-icu"`, asc(supplier.id));
  const types = await activeTypesBySupplier(db, municipalityId);
  return rows.map((row) => ({ ...row, categoryIds: types.get(row.id) ?? [] }));
}

/** The active supplier with this id in this municipality, or null. */
export async function getSupplier(db: Db, municipalityId: string, id: string): Promise<Supplier | null> {
  if (!isUuid(id)) return null;
  const [row] = await db
    .select({ ...currentFields, version: supplier.version, updatedAt: supplier.updatedAt })
    .from(supplier)
    .where(and(eq(supplier.id, id), eq(supplier.municipalityId, municipalityId), eq(supplier.status, 'active')));
  if (!row) return null;
  const types = await activeTypesBySupplier(db, municipalityId, id);
  return { ...row, categoryIds: types.get(id) ?? [] };
}

/** Every revision of a supplier in this municipality, newest first. */
export async function listSupplierRevisions(
  db: Db,
  municipalityId: string,
  supplierId: string,
): Promise<SupplierRevision[]> {
  if (!isUuid(supplierId)) return [];
  const rows = await db
    .select({
      revision: supplierRevision.revision,
      action: supplierRevision.action,
      name: supplierRevision.name,
      address: supplierRevision.address,
      phone: supplierRevision.phone,
      note: supplierRevision.note,
      categoryIds: supplierRevision.categoryIds,
      editorName: supplierRevision.editorName,
      createdAt: supplierRevision.createdAt,
    })
    .from(supplierRevision)
    .innerJoin(supplier, eq(supplier.id, supplierRevision.supplierId))
    .where(and(eq(supplierRevision.supplierId, supplierId), eq(supplier.municipalityId, municipalityId)))
    .orderBy(desc(supplierRevision.revision));
  const ordered = await listAllCategories(db, municipalityId);
  return rows.map((row) => ({ ...row, categoryIds: inTypeOrder(row.categoryIds, ordered) }));
}

/** The merge can use only an active vendor's eligible snapshot, without editor metadata. */
export async function getConflictBase(
  db: Db,
  municipalityId: string,
  id: string,
  version: number,
): Promise<SupplierDetails | null> {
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
      sql`${hidden.note} IS NOT DISTINCT FROM ${supplierRevision.note}`,
      sql`${hidden.categoryIds} = ${supplierRevision.categoryIds}`,
    ));
  const [row] = await db.select({
    name: supplierRevision.name, address: supplierRevision.address, phone: supplierRevision.phone,
    note: supplierRevision.note, categoryIds: supplierRevision.categoryIds,
  }).from(supplierRevision)
    .innerJoin(supplier, eq(supplier.id, supplierRevision.supplierId))
    .where(and(
      eq(supplier.id, id),
      eq(supplier.municipalityId, municipalityId),
      eq(supplier.status, 'active'),
      eq(supplierRevision.revision, version),
      notExists(hiddenSnapshot),
    ));
  if (!row) return null;
  return { ...row, categoryIds: inTypeOrder(row.categoryIds, await listAllCategories(db, municipalityId)) };
}

type Parsed = Extract<ReturnType<typeof parseSupplierInput>, { ok: true }>;
type Refusal = Extract<SaveResult, { ok: false }>;
/** The types a save would set: the ids that exist already, and the name still to create. */
type TypePlan = { ids: string[]; create: string | null };

/** Thrown inside an update's transaction when someone saved first, to undo what it wrote. */
class Stale extends Error {}

/** Thrown inside a save's transaction to undo it and report why. */
class Refused extends Error {
  constructor(readonly result: Refusal) {
    super('vendor save refused');
  }
}

const UNKNOWN_TYPE: Refusal = { ok: false, reason: 'invalid', errors: { categories: 'unknown_category' } };
const ARCHIVED_NAME: Refusal = { ok: false, reason: 'invalid', errors: { newCategory: 'unknown_category' } };

/**
 * Reads only. Every ticked id must be an active type of this municipality. A new name that matches one joins
 * it; any other needs the visitor's confirmation of that same name.
 */
async function planTypes(tx: Tx, municipalityId: string, parsed: Parsed): Promise<TypePlan | Refusal> {
  const types = await listCategories(tx, municipalityId);
  const known = new Set(types.map((type) => type.id));
  if (parsed.categoryIds.some((id) => !known.has(id))) return UNKNOWN_TYPE;
  const name = parsed.newCategory;
  if (name === null) return { ids: parsed.categoryIds, create: null };

  const key = nameKey(name);
  const same = types.find((type) => nameKey(type.name) === key);
  if (same) return { ids: sortedIds([...parsed.categoryIds, same.id]), create: null };
  if (parsed.confirmedNewCategory === null || nameKey(parsed.confirmedNewCategory) !== key) {
    return { ok: false, reason: 'confirm_category', name };
  }
  return { ids: parsed.categoryIds, create: name };
}

/** The ids to link, creating the new type when there is one. Part of the vendor's transaction. */
async function applyTypes(tx: Tx, municipalityId: string, plan: TypePlan): Promise<string[]> {
  if (plan.create === null) return sortedIds(plan.ids);
  const created = await ensureCategory(tx, municipalityId, plan.create);
  if (created === null) throw new Refused(ARCHIVED_NAME);
  return sortedIds([...plan.ids, created]);
}

export async function createSupplier(db: Db, municipalityId: string, input: SupplierInput): Promise<SaveResult> {
  const parsed = parseSupplierInput(input);
  if (!parsed.ok) return { ok: false, reason: 'invalid', errors: parsed.errors };

  try {
    return await db.transaction(async (tx): Promise<SaveResult> => {
      const plan = await planTypes(tx, municipalityId, parsed);
      if ('ok' in plan) return plan;
      const categoryIds = await applyTypes(tx, municipalityId, plan);
      const id = await insertSupplierWithRevision(
        tx, municipalityId, { ...parsed.fields, categoryIds }, parsed.editorName,
      );
      return { ok: true, id, changed: true };
    });
  } catch (error) {
    if (error instanceof Refused) return error.result;
    if (isUniqueViolation(error, NAME_KEY_CONSTRAINT)) {
      return duplicateResult(db, municipalityId, nameKey(parsed.fields.name), error);
    }
    throw error;
  }
}

/**
 * Optimistic update: succeeds only if the stored version still equals `expectedVersion`. The new values, type
 * links and revision n+1 are written in one transaction. Saving what is already stored writes nothing.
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

  const key = nameKey(fields.name);
  let outcome: SaveResult | 'stale';
  try {
    outcome = await db.transaction(async (tx): Promise<SaveResult | 'stale'> => {
      const plan = await planTypes(tx, municipalityId, parsed);
      if ('ok' in plan) return plan;
      if (plan.create === null && sameDetails(current, { ...fields, categoryIds: plan.ids })) {
        return { ok: true, id, changed: false };
      }
      // A version the column cannot hold matches no row; it falls through to the conflict below.
      if (!isStorableVersion(expectedVersion)) return 'stale';
      // The type before the vendor row, as a create does: one lock order, so the two cannot deadlock. A stale
      // update below throws, which undoes a type created here.
      const categoryIds = await applyTypes(tx, municipalityId, plan);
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
      if (!updated) throw new Stale();
      await replaceCategoryLinks(tx, municipalityId, id, categoryIds);
      await tx
        .insert(supplierRevision)
        .values({ supplierId: id, revision: updated.version, action: 'update', ...fields, categoryIds, editorName });
      return { ok: true, id, changed: true };
    });
  } catch (error) {
    if (error instanceof Stale) outcome = 'stale';
    else if (error instanceof Refused) return error.result;
    else if (isUniqueViolation(error, NAME_KEY_CONSTRAINT)) return duplicateResult(db, municipalityId, key, error);
    else throw error;
  }
  if (outcome !== 'stale') return outcome;

  // Someone saved first (or the supplier left the list): report what is stored now.
  const latest = await getSupplier(db, municipalityId, id);
  return latest ? { ok: false, reason: 'conflict', current: latest } : { ok: false, reason: 'not_found' };
}
