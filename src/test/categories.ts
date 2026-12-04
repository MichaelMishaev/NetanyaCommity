import { sql, type SQL } from 'drizzle-orm';
import type { Db } from '@/db/client';
import { nameKey } from '@/lib/name-key';

// Raw SQL fixtures for vendor types. Synthetic data only.

export type CategoryFixture = {
  id: string;
  municipalityId: string;
  name: string;
  sortOrder?: number;
  status?: 'active' | 'archived';
};

export async function insertCategory(db: Db, fixture: CategoryFixture): Promise<void> {
  await db.execute(sql`
    INSERT INTO supplier_category (id, municipality_id, name, name_key, sort_order, status)
    VALUES (
      ${fixture.id}::uuid, ${fixture.municipalityId}::uuid, ${fixture.name}, ${nameKey(fixture.name)},
      ${fixture.sortOrder ?? 0}, ${fixture.status ?? 'active'}
    )
  `);
}

export async function linkCategory(db: Db, supplierId: string, categoryId: string, municipalityId: string): Promise<void> {
  await db.execute(sql`
    INSERT INTO supplier_category_link (supplier_id, category_id, municipality_id)
    VALUES (${supplierId}::uuid, ${categoryId}::uuid, ${municipalityId}::uuid)
  `);
}

/** A `uuid[]` literal. */
export function uuidArray(ids: readonly string[]): SQL {
  if (ids.length === 0) return sql`'{}'::uuid[]`;
  return sql`ARRAY[${sql.join(ids.map((id) => sql`${id}::uuid`), sql`, `)}]`;
}

export async function countRows(
  db: Db,
  table: 'supplier' | 'supplier_revision' | 'supplier_category' | 'supplier_category_link',
): Promise<number> {
  const rows = await db.execute<{ n: number }>(sql`SELECT count(*)::int AS n FROM ${sql.identifier(table)}`);
  return rows[0]?.n ?? -1;
}

/** The type ids linked to a vendor, sorted. */
export async function linkedCategoryIds(db: Db, supplierId: string): Promise<string[]> {
  const rows = await db.execute<{ id: string }>(sql`
    SELECT category_id::text AS id FROM supplier_category_link WHERE supplier_id = ${supplierId}::uuid ORDER BY 1
  `);
  return rows.map((row) => row.id);
}

/** `supplier_revision.category_ids` exactly as stored (order matters), by revision number. */
export async function storedRevisionCategoryIds(db: Db, supplierId: string, revision: number): Promise<string[] | undefined> {
  const rows = await db.execute<{ ids: string[] }>(sql`
    SELECT to_json(category_ids) AS ids FROM supplier_revision
    WHERE supplier_id = ${supplierId}::uuid AND revision = ${revision}
  `);
  return rows[0]?.ids;
}
