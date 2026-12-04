import { sql } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db/client';
import { insertCategory, linkCategory } from '@/test/categories';
import { getTestDb, resetDb } from '@/test/db';

const db = getTestDb();

const municipalityA = '00000000-0000-4000-8000-000000000001';
const municipalityB = '00000000-0000-4000-8000-000000000002';
const supplierA = '00000000-0000-4000-8000-000000000011';

type SupplierFixture = {
  id: string;
  municipalityId: string;
  name: string;
  nameKey?: string;
  phone?: string | null;
  status?: 'active' | 'archived';
};

function postgresErrorCode(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) return undefined;
  const record = error as { code?: unknown; cause?: unknown };
  if (typeof record.code === 'string') return record.code;
  if (typeof record.cause !== 'object' || record.cause === null) return undefined;
  const cause = record.cause as { code?: unknown };
  return typeof cause.code === 'string' ? cause.code : undefined;
}

async function expectPostgresErrorCode(operation: Promise<unknown>, code: string): Promise<void> {
  let error: unknown;
  try {
    await operation;
  } catch (caught) {
    error = caught;
  }
  expect(postgresErrorCode(error)).toBe(code);
}

async function insertMunicipality(db: Db, id: string, slug: string): Promise<void> {
  await db.execute(sql`
    INSERT INTO municipality (id, slug, name)
    VALUES (${id}::uuid, ${slug}, ${`עיר ${slug}`});
  `);
}

async function insertAcademicYear(
  db: Db,
  id: string,
  municipalityId: string,
  label: string,
  isCurrent: boolean,
): Promise<void> {
  await db.execute(sql`
    INSERT INTO academic_year (id, municipality_id, label, starts_on, ends_on, is_current)
    VALUES (${id}::uuid, ${municipalityId}::uuid, ${label}, DATE '2026-09-01', DATE '2027-08-31', ${isCurrent});
  `);
}

async function insertSupplier(db: Db, fixture: SupplierFixture): Promise<void> {
  const nameKey = fixture.nameKey ?? fixture.name;
  const phone = fixture.phone ?? null;
  const status = fixture.status ?? 'active';
  await db.execute(sql`
    INSERT INTO supplier (
      id, municipality_id, name, name_key, address, phone, status, version, created_at, updated_at
    )
    VALUES (
      ${fixture.id}::uuid, ${fixture.municipalityId}::uuid, ${fixture.name}, ${nameKey},
      NULL, ${phone}, ${status}, 1, NOW(), NOW()
    );
  `);
}

beforeEach(async () => {
  await resetDb(db);
});

describe('database schema', () => {
  it('rejects a second current academic year for one municipality', async () => {
    await insertMunicipality(db, municipalityA, 'schema-a');
    await insertAcademicYear(db, '00000000-0000-4000-8000-000000000101', municipalityA, 'תשפ״ז', true);
    // Non-current years are unrestricted: the unique index must be partial (WHERE is_current).
    await expect(
      insertAcademicYear(db, '00000000-0000-4000-8000-000000000103', municipalityA, 'תשפ״ה', false),
    ).resolves.toBeUndefined();
    await expect(
      insertAcademicYear(db, '00000000-0000-4000-8000-000000000104', municipalityA, 'תשפ״ו', false),
    ).resolves.toBeUndefined();

    await expectPostgresErrorCode(
      insertAcademicYear(db, '00000000-0000-4000-8000-000000000102', municipalityA, 'תשפ״ח', true),
      '23505',
    );
  });

  it('rejects two suppliers with the same name_key in one municipality', async () => {
    await insertMunicipality(db, municipalityA, 'schema-a');
    await insertMunicipality(db, municipalityB, 'schema-b');
    await insertSupplier(db, { id: supplierA, municipalityId: municipalityA, name: 'ספק ראשון', nameKey: 'ספק' });

    await expectPostgresErrorCode(
      insertSupplier(db, {
        id: '00000000-0000-4000-8000-000000000012',
        municipalityId: municipalityA,
        name: 'ספק שני',
        nameKey: 'ספק',
      }),
      '23505',
    );

    await expect(
      insertSupplier(db, {
        id: '00000000-0000-4000-8000-000000000013',
        municipalityId: municipalityB,
        name: 'ספק של עיר אחרת',
        nameKey: 'ספק',
      }),
    ).resolves.toBeUndefined();
  });

  it('rejects a malformed phone', async () => {
    await insertMunicipality(db, municipalityA, 'schema-a');

    await expectPostgresErrorCode(
      insertSupplier(db, {
        id: '00000000-0000-4000-8000-000000000021',
        municipalityId: municipalityA,
        name: 'טלפון חסר אפס',
        phone: '533202289',
      }),
      '23514',
    );
    await expectPostgresErrorCode(
      insertSupplier(db, {
        id: '00000000-0000-4000-8000-000000000022',
        municipalityId: municipalityA,
        name: 'טלפון ללא מקף',
        phone: '098308811',
      }),
      '23514',
    );

    const validPhones: Array<string | null> = ['09-8308811', '053-3202289', '1-800-123-456', '*6050', null];
    for (const [index, phone] of validPhones.entries()) {
      await expect(
        insertSupplier(db, {
          id: `00000000-0000-4000-8000-00000000003${index}`,
          municipalityId: municipalityA,
          name: `טלפון תקין ${index}`,
          phone,
        }),
      ).resolves.toBeUndefined();
    }
  });

  it('rejects a duplicate revision number for one supplier', async () => {
    await insertMunicipality(db, municipalityA, 'schema-a');
    await insertSupplier(db, { id: supplierA, municipalityId: municipalityA, name: 'ספק עם היסטוריה' });
    await db.execute(sql`
      INSERT INTO supplier_revision (id, supplier_id, revision, action, name, address, phone, editor_name, created_at)
      VALUES (
        '00000000-0000-4000-8000-000000000041'::uuid, ${supplierA}::uuid, 1, 'create',
        'ספק עם היסטוריה', NULL, NULL, NULL, NOW()
      );
    `);

    await expectPostgresErrorCode(
      db.execute(sql`
        INSERT INTO supplier_revision (id, supplier_id, revision, action, name, address, phone, editor_name, created_at)
        VALUES (
          '00000000-0000-4000-8000-000000000042'::uuid, ${supplierA}::uuid, 1, 'update',
          'ספק עם היסטוריה', NULL, NULL, NULL, NOW()
        );
      `),
      '23505',
    );
  });

  it('rejects an unknown committee scope, supplier status and revision action', async () => {
    await insertMunicipality(db, municipalityA, 'schema-a');
    await insertAcademicYear(db, '00000000-0000-4000-8000-000000000151', municipalityA, 'תשפ״ז', true);

    await expectPostgresErrorCode(
      db.execute(sql`
        INSERT INTO committee (municipality_id, academic_year_id, school_id, scope, name)
        VALUES (${municipalityA}::uuid, '00000000-0000-4000-8000-000000000151'::uuid, NULL, 'regional', 'ועד');
      `),
      '23514',
    );
    await expectPostgresErrorCode(
      db.execute(sql`
        INSERT INTO supplier (
          id, municipality_id, name, name_key, address, phone, status, version, created_at, updated_at
        )
        VALUES (
          '00000000-0000-4000-8000-000000000052'::uuid, ${municipalityA}::uuid,
          'ספק לא מוכר', 'ספק לא מוכר', NULL, NULL, 'pending', 1, NOW(), NOW()
        );
      `),
      '23514',
    );

    await insertSupplier(db, { id: supplierA, municipalityId: municipalityA, name: 'ספק תקין' });
    await expectPostgresErrorCode(
      db.execute(sql`
        INSERT INTO supplier_revision (id, supplier_id, revision, action, name, address, phone, editor_name, created_at)
        VALUES (
          '00000000-0000-4000-8000-000000000053'::uuid, ${supplierA}::uuid, 1, 'archive',
          'ספק תקין', NULL, NULL, NULL, NOW()
        );
      `),
      '23514',
    );
  });
});

describe('database schema: vendor types', () => {
  const typeA = '00000000-0000-4000-8000-0000000000a1';
  const typeB = '00000000-0000-4000-8000-0000000000b1';
  const supplierB = '00000000-0000-4000-8000-000000000012';

  beforeEach(async () => {
    await insertMunicipality(db, municipalityA, 'schema-a');
    await insertMunicipality(db, municipalityB, 'schema-b');
  });

  async function seedTwoCities() {
    await insertSupplier(db, { id: supplierA, municipalityId: municipalityA, name: 'ספק א' });
    await insertSupplier(db, { id: supplierB, municipalityId: municipalityB, name: 'ספק ב' });
    await insertCategory(db, { id: typeA, municipalityId: municipalityA, name: 'סוג' });
    await insertCategory(db, { id: typeB, municipalityId: municipalityB, name: 'סוג' });
  }

  it('rejects two types with the same name_key in one municipality, allows it across municipalities', async () => {
    await insertCategory(db, { id: typeA, municipalityId: municipalityA, name: 'סוג' });
    await expect(insertCategory(db, { id: typeB, municipalityId: municipalityB, name: 'סוג' })).resolves.toBeUndefined();

    await expect(
      insertCategory(db, { id: '00000000-0000-4000-8000-0000000000a2', municipalityId: municipalityA, name: 'סוג' }),
    ).rejects.toMatchObject({ cause: { code: '23505', constraint_name: 'supplier_category_name_key' } });
  });

  it('gives a new type the default icon, hue, order and status', async () => {
    await db.execute(sql`
      INSERT INTO supplier_category (municipality_id, name, name_key) VALUES (${municipalityA}::uuid, 'סוג', 'סוג')
    `);
    const rows = await db.execute(sql`SELECT icon, hue, sort_order, status FROM supplier_category`);
    expect([...rows]).toEqual([{ icon: 'bag', hue: 'amber', sort_order: 0, status: 'active' }]);
  });

  it.each([
    ['status', sql`status`, 'hidden'],
    ['hue', sql`hue`, 'purple'],
  ])('rejects an unknown type %s', async (_label, column, value) => {
    await insertCategory(db, { id: typeA, municipalityId: municipalityA, name: 'סוג' });
    await expectPostgresErrorCode(db.execute(sql`UPDATE supplier_category SET ${column} = ${value}`), '23514');
  });

  it('rejects a link between a vendor of one municipality and a type of another', async () => {
    await seedTwoCities();
    await expect(linkCategory(db, supplierA, typeA, municipalityA)).resolves.toBeUndefined();

    for (const municipalityId of [municipalityA, municipalityB]) {
      await expectPostgresErrorCode(linkCategory(db, supplierA, typeB, municipalityId), '23503');
      await expectPostgresErrorCode(linkCategory(db, supplierB, typeA, municipalityId), '23503');
    }
  });

  it('rejects a duplicate link', async () => {
    await seedTwoCities();
    await linkCategory(db, supplierA, typeA, municipalityA);

    await expectPostgresErrorCode(linkCategory(db, supplierA, typeA, municipalityA), '23505');
  });

  it('rejects a 41-character type name and a 141-character note', async () => {
    await expect(insertCategory(db, { id: typeA, municipalityId: municipalityA, name: 'א'.repeat(40) })).resolves.toBeUndefined();
    await expectPostgresErrorCode(
      insertCategory(db, { id: typeB, municipalityId: municipalityA, name: 'ב'.repeat(41) }),
      '23514',
    );

    await insertSupplier(db, { id: supplierA, municipalityId: municipalityA, name: 'ספק' });
    await expect(db.execute(sql`UPDATE supplier SET note = ${'א'.repeat(140)}`)).resolves.toBeDefined();
    await expectPostgresErrorCode(db.execute(sql`UPDATE supplier SET note = ${'א'.repeat(141)}`), '23514');

    const revision = (note: string, number: number) => db.execute(sql`
      INSERT INTO supplier_revision (supplier_id, revision, action, name, note)
      VALUES (${supplierA}::uuid, ${number}, 'create', 'ספק', ${note})
    `);
    await expect(revision('א'.repeat(140), 1)).resolves.toBeDefined();
    await expectPostgresErrorCode(revision('א'.repeat(141), 2), '23514');
  });

  it('existing revision rows read category_ids as an empty array', async () => {
    await insertSupplier(db, { id: supplierA, municipalityId: municipalityA, name: 'ספק' });
    // The insert a row written before types would amount to: no note, no category_ids.
    await db.execute(sql`
      INSERT INTO supplier_revision (supplier_id, revision, action, name) VALUES (${supplierA}::uuid, 1, 'create', 'ספק')
    `);

    const rows = await db.execute(sql`SELECT note, to_json(category_ids) AS ids FROM supplier_revision`);
    expect([...rows]).toEqual([{ note: null, ids: [] }]);
  });
});
