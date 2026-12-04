import { sql } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db/client';
import type { SaveResult, SupplierInput } from '@/server/contracts';
import { insertCategory, linkCategory, uuidArray } from '@/test/categories';
import { getTestDb, resetDb } from '@/test/db';
import {
  createSupplier,
  getSupplier,
  listSupplierRevisions,
  listSuppliers,
  updateSupplier,
} from './service';

const db = getTestDb();

const municipalityA = '10000000-0000-4000-8000-000000000001';
const municipalityB = '10000000-0000-4000-8000-000000000002';
const typeA = '10000000-0000-4000-8000-0000000000a1';
const typeB = '10000000-0000-4000-8000-0000000000b1';
const typeOf = (municipalityId: string) => (municipalityId === municipalityA ? typeA : typeB);

type SupplierFixture = {
  id: string;
  municipalityId: string;
  name: string;
  nameKey?: string;
  address?: string | null;
  phone?: string | null;
  status?: 'active' | 'archived';
  version?: number;
};

function input(overrides: Partial<SupplierInput> = {}): SupplierInput {
  return {
    name: 'ספק בדיקה',
    address: 'רחוב הבדיקה 1',
    phone: '09-8308811',
    editorName: 'עורכת בדיקה',
    note: '',
    categoryIds: [typeA],
    newCategory: '',
    confirmedNewCategory: '',
    ...overrides,
  };
}

function supplierIdFrom(result: SaveResult, changed: boolean): string {
  expect(result).toMatchObject({ ok: true, changed });
  if (!result.ok) throw new Error('Expected a successful supplier save');
  return result.id;
}

async function insertMunicipality(db: Db, id: string, slug: string): Promise<void> {
  await db.execute(sql`
    INSERT INTO municipality (id, slug, name)
    VALUES (${id}::uuid, ${slug}, ${`עיר ${slug}`});
  `);
}

async function insertSupplier(db: Db, fixture: SupplierFixture): Promise<void> {
  const nameKey = fixture.nameKey ?? fixture.name;
  const address = fixture.address ?? null;
  const phone = fixture.phone ?? null;
  const status = fixture.status ?? 'active';
  const version = fixture.version ?? 1;
  await db.execute(sql`
    INSERT INTO supplier (
      id, municipality_id, name, name_key, address, phone, status, version, created_at, updated_at
    )
    VALUES (
      ${fixture.id}::uuid, ${fixture.municipalityId}::uuid, ${fixture.name}, ${nameKey},
      ${address}, ${phone}, ${status}, ${version}, NOW(), NOW()
    );
  `);
  await linkCategory(db, fixture.id, typeOf(fixture.municipalityId), fixture.municipalityId);
}

async function insertRevision(
  db: Db,
  supplier: SupplierFixture,
  revision = supplier.version ?? 1,
): Promise<void> {
  await db.execute(sql`
    INSERT INTO supplier_revision (id, supplier_id, revision, action, name, address, phone, editor_name, created_at, category_ids)
    VALUES (
      gen_random_uuid(), ${supplier.id}::uuid, ${revision}, 'create', ${supplier.name},
      ${supplier.address ?? null}, ${supplier.phone ?? null}, 'בדיקת היסטוריה', NOW(),
      ${uuidArray([typeOf(supplier.municipalityId)])}
    );
  `);
}

async function insertSupplierWithRevision(db: Db, supplier: SupplierFixture): Promise<void> {
  await insertSupplier(db, supplier);
  await insertRevision(db, supplier);
}

beforeEach(async () => {
  await resetDb(db);
  await insertMunicipality(db, municipalityA, 'service-a');
  await insertMunicipality(db, municipalityB, 'service-b');
  await insertCategory(db, { id: typeA, municipalityId: municipalityA, name: 'סוג בדיקה' });
  await insertCategory(db, { id: typeB, municipalityId: municipalityB, name: 'סוג בדיקה' });
});

describe('supplier service', () => {
  it('createSupplier writes the supplier and revision 1', async () => {
    const created = await createSupplier(
      db,
      municipalityA,
      input({ name: 'ספק שנוצר', address: '  ', phone: '098308811', editorName: 'עורכת ראשונה' }),
    );
    const supplierId = supplierIdFrom(created, true);

    const supplier = await getSupplier(db, municipalityA, supplierId);
    expect(supplier).toMatchObject({
      id: supplierId,
      name: 'ספק שנוצר',
      address: null,
      phone: '09-8308811',
      version: 1,
    });
    const revisions = await listSupplierRevisions(db, municipalityA, supplierId);
    expect(revisions).toHaveLength(1);
    expect(revisions.at(0)).toMatchObject({
      revision: 1,
      action: 'create',
      name: 'ספק שנוצר',
      address: null,
      phone: '09-8308811',
      editorName: 'עורכת ראשונה',
    });

    const anonymous = await createSupplier(db, municipalityA, input({ name: 'ספק ללא שם עורך', editorName: '' }));
    const anonymousId = supplierIdFrom(anonymous, true);
    const anonymousRevisions = await listSupplierRevisions(db, municipalityA, anonymousId);
    expect(anonymousRevisions.at(0)?.editorName).toBeNull();
  });

  it('createSupplier rejects invalid input without writing', async () => {
    const invalid = await createSupplier(db, municipalityA, input({ name: '', phone: '533202289' }));
    expect(invalid).toMatchObject({ ok: false, reason: 'invalid' });
    if (invalid.ok || invalid.reason !== 'invalid') throw new Error('Expected invalid input result');
    expect(invalid.errors.name).toBe('required');
    expect(invalid.errors.phone).toBe('invalid_phone');

    const tooLong = await createSupplier(db, municipalityA, input({ name: 'א'.repeat(121) }));
    expect(tooLong).toMatchObject({ ok: false, reason: 'invalid' });
    if (tooLong.ok || tooLong.reason !== 'invalid') throw new Error('Expected invalid input result');
    expect(tooLong.errors.name).toBe('too_long');
    expect(await listSuppliers(db, municipalityA)).toHaveLength(0);
  });

  it('createSupplier rejects a duplicate after normalization', async () => {
    const existingId = '10000000-0000-4000-8000-000000000011';
    await insertSupplierWithRevision(db, {
      id: existingId,
      municipalityId: municipalityA,
      name: 'מתנ"ס דרום',
      nameKey: 'מתנ"ס דרום',
    });

    const duplicate = await createSupplier(db, municipalityA, input({ name: 'מתנ״ס  דרום' }));
    expect(duplicate).toMatchObject({ ok: false, reason: 'duplicate', existingId });
  });

  it('updateSupplier writes revision n+1 in the same transaction', async () => {
    const supplier = {
      id: '10000000-0000-4000-8000-000000000021',
      municipalityId: municipalityA,
      name: 'ספק לפני עדכון',
      address: 'כתובת ישנה',
      phone: '09-8308811',
    };
    await insertSupplierWithRevision(db, supplier);

    const updated = await updateSupplier(
      db,
      municipalityA,
      supplier.id,
      1,
      input({ name: 'ספק אחרי עדכון', address: 'כתובת חדשה', phone: '0533202289' }),
    );
    supplierIdFrom(updated, true);

    expect(await getSupplier(db, municipalityA, supplier.id)).toMatchObject({
      version: 2,
      name: 'ספק אחרי עדכון',
      address: 'כתובת חדשה',
      phone: '053-3202289',
    });
    const revisions = await listSupplierRevisions(db, municipalityA, supplier.id);
    expect(revisions.map((revision) => revision.revision)).toEqual([2, 1]);
    expect(revisions.at(0)).toMatchObject({
      revision: 2,
      action: 'update',
      name: 'ספק אחרי עדכון',
      address: 'כתובת חדשה',
      phone: '053-3202289',
    });
  });

  it('updateSupplier with unchanged values writes nothing', async () => {
    const supplier = {
      id: '10000000-0000-4000-8000-000000000031',
      municipalityId: municipalityA,
      name: 'ספק ללא שינוי',
      address: 'כתובת קבועה',
      phone: '09-8308811',
    };
    await insertSupplierWithRevision(db, supplier);

    const result = await updateSupplier(
      db,
      municipalityA,
      supplier.id,
      1,
      input({ name: supplier.name, address: supplier.address, phone: '098308811' }),
    );
    supplierIdFrom(result, false);
    expect(await getSupplier(db, municipalityA, supplier.id)).toMatchObject({ version: 1 });
    expect(await listSupplierRevisions(db, municipalityA, supplier.id)).toHaveLength(1);
  });

  it('updateSupplier rejects a stale version', async () => {
    const supplier = {
      id: '10000000-0000-4000-8000-000000000041',
      municipalityId: municipalityA,
      name: 'ספק שמור',
      address: 'כתובת שמורה',
      phone: '09-8308811',
    };
    await insertSupplierWithRevision(db, supplier);

    const result = await updateSupplier(
      db,
      municipalityA,
      supplier.id,
      0,
      input({ name: 'ניסיון מיושן', address: 'כתובת אחרת', phone: '0533202289' }),
    );
    expect(result).toMatchObject({ ok: false, reason: 'conflict' });
    if (result.ok || result.reason !== 'conflict') throw new Error('Expected conflict result');
    expect(result.current).toMatchObject({
      id: supplier.id,
      name: supplier.name,
      address: supplier.address,
      phone: supplier.phone,
      version: 1,
    });
    expect(await getSupplier(db, municipalityA, supplier.id)).toMatchObject({
      name: supplier.name,
      address: supplier.address,
      phone: supplier.phone,
      version: 1,
    });
    expect(await listSupplierRevisions(db, municipalityA, supplier.id)).toHaveLength(1);
  });

  it('parallel updates with the same version: exactly one wins', async () => {
    const supplier = {
      id: '10000000-0000-4000-8000-000000000051',
      municipalityId: municipalityA,
      name: 'ספק לתחרות',
      address: 'כתובת תחרות',
      phone: '09-8308811',
    };
    await insertSupplierWithRevision(db, supplier);

    const names = ['עדכון א', 'עדכון ב', 'עדכון ג', 'עדכון ד', 'עדכון ה'];
    const results = await Promise.all(
      names.map((name) => updateSupplier(db, municipalityA, supplier.id, 1, input({ name }))),
    );
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.filter((result) => !result.ok && result.reason === 'conflict')).toHaveLength(4);
    const winnerIndex = results.findIndex((result) => result.ok);
    const winnerName = names[winnerIndex];
    expect(winnerName).toBeDefined();
    expect(await getSupplier(db, municipalityA, supplier.id)).toMatchObject({ version: 2, name: winnerName });
    const revisions = await listSupplierRevisions(db, municipalityA, supplier.id);
    expect(revisions).toHaveLength(2);
    expect(revisions.find((revision) => revision.revision === 2)).toMatchObject({ name: winnerName });
  });

  it('updateSupplier into another supplier\'s name is a duplicate', async () => {
    const target = {
      id: '10000000-0000-4000-8000-000000000061',
      municipalityId: municipalityA,
      name: 'ספק לעריכה',
      address: 'כתובת לעריכה',
      phone: '09-8308811',
    };
    const existing = {
      id: '10000000-0000-4000-8000-000000000062',
      municipalityId: municipalityA,
      name: 'ספק תפוס',
      address: 'כתובת תפוסה',
      phone: '053-3202289',
    };
    await insertSupplierWithRevision(db, target);
    await insertSupplierWithRevision(db, existing);

    const result = await updateSupplier(db, municipalityA, target.id, 1, input({ name: existing.name }));
    expect(result).toMatchObject({ ok: false, reason: 'duplicate', existingId: existing.id });
  });

  it('suppliers are scoped by municipality', async () => {
    const supplierInA = {
      id: '10000000-0000-4000-8000-000000000071',
      municipalityId: municipalityA,
      name: 'ספק בעיר א',
      address: 'כתובת א',
      phone: '09-8308811',
    };
    const supplierInB = {
      id: '10000000-0000-4000-8000-000000000072',
      municipalityId: municipalityB,
      name: 'ספק בעיר ב',
      address: 'כתובת ב',
      phone: '053-3202289',
    };
    await insertSupplierWithRevision(db, supplierInA);
    await insertSupplierWithRevision(db, supplierInB);

    expect(await getSupplier(db, municipalityB, supplierInA.id)).toBeNull();
    const update = await updateSupplier(db, municipalityB, supplierInA.id, 1, input({ name: 'ניסיון זר', categoryIds: [typeB] }));
    expect(update).toMatchObject({ ok: false, reason: 'not_found' });
    const suppliersInB = await listSuppliers(db, municipalityB);
    expect(suppliersInB.map((supplier) => supplier.id)).toEqual([supplierInB.id]);
    expect(suppliersInB.map((supplier) => supplier.id)).not.toContain(supplierInA.id);
    expect(await listSupplierRevisions(db, municipalityB, supplierInA.id)).toEqual([]);
  });

  it('listSuppliers returns active suppliers sorted in Hebrew order', async () => {
    await insertSupplier(db, {
      id: '10000000-0000-4000-8000-000000000081',
      municipalityId: municipalityA,
      name: 'ב',
    });
    await insertSupplier(db, {
      id: '10000000-0000-4000-8000-000000000082',
      municipalityId: municipalityA,
      name: 'ד',
    });
    await insertSupplier(db, {
      id: '10000000-0000-4000-8000-000000000083',
      municipalityId: municipalityA,
      name: 'א',
    });
    await insertSupplier(db, {
      id: '10000000-0000-4000-8000-000000000084',
      municipalityId: municipalityA,
      name: 'ג',
      status: 'archived',
    });

    expect((await listSuppliers(db, municipalityA)).map((supplier) => supplier.name)).toEqual(['א', 'ב', 'ד']);
  });
});
