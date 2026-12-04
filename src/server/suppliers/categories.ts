import { and, asc, eq, max, sql } from 'drizzle-orm';
import type { Db } from '@/db/client';
import { supplierCategory } from '@/db/schema';
import { nameKey } from '@/lib/name-key';
import type { SupplierCategory } from '../contracts';

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/** The order types are shown in: their own order, then Hebrew name. */
const ORDER = [
  asc(supplierCategory.sortOrder),
  sql`${supplierCategory.name} COLLATE "he-IL-x-icu"`,
  asc(supplierCategory.id),
] as const;

/** The active types of a municipality. */
export async function listCategories(db: Db | Tx, municipalityId: string): Promise<SupplierCategory[]> {
  return db
    .select({
      id: supplierCategory.id,
      name: supplierCategory.name,
      icon: supplierCategory.icon,
      hue: supplierCategory.hue,
    })
    .from(supplierCategory)
    .where(and(eq(supplierCategory.municipalityId, municipalityId), eq(supplierCategory.status, 'active')))
    .orderBy(...ORDER);
}

/** Every type, archived ones too, in the same order: history still names them. */
export async function listAllCategories(db: Db | Tx, municipalityId: string): Promise<{ id: string; name: string }[]> {
  return db
    .select({ id: supplierCategory.id, name: supplierCategory.name })
    .from(supplierCategory)
    .where(eq(supplierCategory.municipalityId, municipalityId))
    .orderBy(...ORDER);
}

async function findByKey(db: Db | Tx, municipalityId: string, key: string) {
  const [row] = await db
    .select({ id: supplierCategory.id, status: supplierCategory.status })
    .from(supplierCategory)
    .where(and(eq(supplierCategory.municipalityId, municipalityId), eq(supplierCategory.nameKey, key)));
  return row;
}

/**
 * The id of the active type with this name, creating it (last in order) when there is none; null when the name
 * is held by an archived type. Two saves creating one name together end up on one row: the second insert waits,
 * does nothing, and reads the first.
 */
export async function ensureCategory(tx: Tx, municipalityId: string, name: string): Promise<string | null> {
  const key = nameKey(name);
  let found = await findByKey(tx, municipalityId, key);
  if (!found) {
    const [last] = await tx
      .select({ order: max(supplierCategory.sortOrder) })
      .from(supplierCategory)
      .where(eq(supplierCategory.municipalityId, municipalityId));
    await tx
      .insert(supplierCategory)
      .values({ municipalityId, name, nameKey: key, sortOrder: (last?.order ?? 0) + 1 })
      .onConflictDoNothing({ target: [supplierCategory.municipalityId, supplierCategory.nameKey] });
    found = await findByKey(tx, municipalityId, key);
  }
  if (!found) throw new Error('supplier category insert returned no row');
  return found.status === 'active' ? found.id : null;
}
