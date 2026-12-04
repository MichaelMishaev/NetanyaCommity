import { and, eq, sql } from 'drizzle-orm';
import { nameKey } from '@/lib/name-key';
import { listCategories } from '@/server/suppliers/categories';
import { insertSupplierWithRevision, replaceCategoryLinks, sortedIds } from '@/server/suppliers/service';
import { parseSupplierFields } from '@/server/suppliers/validation';
import type { Db } from '../client';
import { municipality, supplier, supplierCategoryLink, supplierRevision } from '../schema';

export type VendorFile = {
  /** The editor name on every revision the import writes. */
  editorName: string;
  suppliers: { name: string; address: string | null; phone: string | null; note: string | null; categories: string[] }[];
};

/** Fails closed: the import writes private people's numbers and runs against this computer only. */
export function assertLocalDatabase(url: string): void {
  const { hostname } = new URL(url);
  if (hostname !== 'localhost' && hostname !== '127.0.0.1') {
    throw new Error(`The vendor import runs against a local database only, not ${hostname}`);
  }
}

/**
 * Adds the file's vendors in one transaction. A vendor already listed (by name) that has no type gets the
 * file's types, and its note if it has none, as a new revision; one that has a type is left alone. Names,
 * addresses and phones of listed vendors are never overwritten.
 */
export async function importVendors(
  db: Db,
  municipalitySlug: string,
  file: VendorFile,
): Promise<{ created: number; typed: number; skipped: number }> {
  return db.transaction(async (tx) => {
    const [city] = await tx.select({ id: municipality.id }).from(municipality).where(eq(municipality.slug, municipalitySlug));
    if (!city) throw new Error(`No municipality "${municipalitySlug}"; run the seed first`);
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`import:${municipalitySlug}`}))`);
    const types = new Map((await listCategories(tx, city.id)).map((type) => [nameKey(type.name), type.id]));

    const report = { created: 0, typed: 0, skipped: 0 };
    for (const raw of file.suppliers) {
      const parsed = parseSupplierFields({
        name: raw.name, address: raw.address ?? '', phone: raw.phone ?? '', note: raw.note ?? '',
        editorName: file.editorName,
      });
      if (!parsed.ok) throw new Error(`Invalid vendor "${raw.name}": ${JSON.stringify(parsed.errors)}`);
      const categoryIds = sortedIds(
        raw.categories.map((name) => {
          const id = types.get(nameKey(name));
          if (!id) throw new Error(`Unknown type "${name}" on vendor "${raw.name}"`);
          return id;
        }),
      );

      const [existing] = await tx
        .select()
        .from(supplier)
        .where(and(eq(supplier.municipalityId, city.id), eq(supplier.nameKey, nameKey(parsed.fields.name))))
        .for('update');
      if (!existing) {
        await insertSupplierWithRevision(tx, city.id, { ...parsed.fields, categoryIds }, parsed.editorName);
        report.created += 1;
        continue;
      }
      const linked = await tx.$count(supplierCategoryLink, eq(supplierCategoryLink.supplierId, existing.id));
      if (linked > 0 || existing.status !== 'active') {
        report.skipped += 1;
        continue;
      }
      const note = existing.note ?? parsed.fields.note;
      const version = existing.version + 1;
      await tx.update(supplier).set({ note, version, updatedAt: sql`now()` }).where(eq(supplier.id, existing.id));
      await replaceCategoryLinks(tx, city.id, existing.id, categoryIds);
      await tx.insert(supplierRevision).values({
        supplierId: existing.id, revision: version, action: 'update', name: existing.name, address: existing.address,
        phone: existing.phone, note, categoryIds, editorName: parsed.editorName,
      });
      report.typed += 1;
    }
    return report;
  });
}
