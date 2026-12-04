import { sql } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { municipality } from '@/db/schema';
import { createSupplier, listSupplierRevisions, listSuppliers } from '@/server/suppliers/service';
import { countRows, insertCategory } from '@/test/categories';
import { getTestDb, resetDb } from '@/test/db';
import { assertLocalDatabase, importVendors, type VendorFile } from './vendors';

// Synthetic data only.
const db = getTestDb();
const city = '9a000000-0000-4000-8000-000000000001';
const first = '9a000000-0000-4000-8000-0000000000a1';
const second = '9a000000-0000-4000-8000-0000000000a2';

const file: VendorFile = {
  editorName: 'ייבוא בדיקה',
  suppliers: [
    { name: 'ספק קיים', address: 'כתובת מהקובץ', phone: '09-2222222', note: 'הערה', categories: ['סוג ראשון'] },
    { name: 'ספק חדש', address: null, phone: '052-1234567', note: null, categories: ['סוג ראשון', 'סוג שני'] },
  ],
};

beforeEach(async () => {
  await resetDb(db);
  await db.insert(municipality).values({ id: city, slug: 'import', name: 'עיר בדיקה' });
  await insertCategory(db, { id: first, municipalityId: city, name: 'סוג ראשון', sortOrder: 1 });
  await insertCategory(db, { id: second, municipalityId: city, name: 'סוג שני', sortOrder: 2 });
});

/** A vendor from before types: no note, no links. */
async function existingUntyped() {
  const created = await createSupplier(db, city, {
    name: 'ספק קיים', address: 'כתובת באתר', phone: '09-1111111', note: '', editorName: '',
    categoryIds: [first], newCategory: '', confirmedNewCategory: '',
  });
  if (!created.ok) throw new Error('Expected a synthetic vendor');
  await db.execute(sql`DELETE FROM supplier_category_link`);
  return created.id;
}

describe('importVendors', () => {
  it('creates new vendors and types an existing untyped one without changing its address or phone', async () => {
    const id = await existingUntyped();

    expect(await importVendors(db, 'import', file)).toEqual({ created: 1, typed: 1, skipped: 0 });

    const listed = await listSuppliers(db, city);
    expect(listed.find((vendor) => vendor.id === id)).toMatchObject({
      address: 'כתובת באתר', phone: '09-1111111', note: 'הערה', categoryIds: [first],
    });
    expect(listed.find((vendor) => vendor.name === 'ספק חדש')?.categoryIds).toEqual([first, second]);
    expect(await listSupplierRevisions(db, city, id)).toHaveLength(2);
  });

  it('changes nothing on a second run', async () => {
    await importVendors(db, 'import', file);
    const revisions = await countRows(db, 'supplier_revision');

    expect(await importVendors(db, 'import', file)).toEqual({ created: 0, typed: 0, skipped: 2 });
    expect(await countRows(db, 'supplier_revision')).toBe(revisions);
  });

  it('writes nothing when the file names an unknown type', async () => {
    const extra = { name: 'עוד ספק', address: null, phone: null, note: null, categories: ['אין כזה'] };
    const bad = { ...file, suppliers: [...file.suppliers, extra] };

    await expect(importVendors(db, 'import', bad)).rejects.toThrow(/אין כזה/);
    expect(await countRows(db, 'supplier')).toBe(0);
  });
});

describe('assertLocalDatabase', () => {
  it('allows only a database on this computer', () => {
    expect(() => assertLocalDatabase('postgres://u:p@localhost:5433/netanya')).not.toThrow();
    expect(() => assertLocalDatabase('postgres://u:p@127.0.0.1:5433/netanya')).not.toThrow();
    expect(() => assertLocalDatabase('postgres://u:p@db.example.com:5432/netanya')).toThrow(/local/);
  });
});
