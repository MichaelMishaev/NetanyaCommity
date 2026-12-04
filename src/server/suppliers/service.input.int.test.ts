import { sql } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { SupplierInput } from '@/server/contracts';
import { insertCategory } from '@/test/categories';
import { getTestDb, resetDb } from '@/test/db';
import { createSupplier, getSupplier, listSupplierRevisions, listSuppliers, updateSupplier } from './service';

// Hostile or odd input on the public write path must give a normal result, never a database error.

const db = getTestDb();

const city = '30000000-0000-4000-8000-000000000001';
const type = '30000000-0000-4000-8000-0000000000a1';

function input(overrides: Partial<SupplierInput> = {}): SupplierInput {
  return { name: 'היכל התרבות נתניה', address: 'רזיאל 4', phone: '09-8308811', editorName: '',
    note: '', categoryIds: [type], newCategory: '', confirmedNewCategory: '', ...overrides };
}

async function createOk(values: SupplierInput): Promise<string> {
  const result = await createSupplier(db, city, values);
  if (!result.ok) throw new Error(`expected a saved supplier, got ${result.reason}`);
  return result.id;
}

beforeEach(async () => {
  await resetDb(db);
  await db.execute(sql`INSERT INTO municipality (id, slug, name) VALUES (${city}::uuid, 'input-city', 'עיר בדיקה')`);
  await insertCategory(db, { id: type, municipalityId: city, name: 'סוג בדיקה' });
});

describe('invisible characters in supplier names', () => {
  it.each([
    ['a trailing RLM', 'היכל התרבות נתניה\u200F'],
    ['a leading RLM', '\u200Fהיכל התרבות נתניה'],
    ['a ZWSP before a space', 'היכל\u200B התרבות נתניה'],
    ['a BOM and an LRM', '\uFEFFהיכל התרבות\u200E נתניה'],
    ['a trailing combining grapheme joiner', 'היכל התרבות נתניה\u034F'],
    ['a trailing Hangul filler', 'היכל התרבות נתניה\u3164'],
    ['a trailing Braille blank', 'היכל התרבות נתניה\u2800'],
    ['a variation selector', 'היכל\uFE0F התרבות נתניה'],
  ])('rejects the same name with %s as a duplicate', async (_label, name) => {
    const existingId = await createOk(input());

    expect(await createSupplier(db, city, input({ name }))).toEqual({ ok: false, reason: 'duplicate', existingId });
  });

  it('stores the name without its format characters', async () => {
    const id = await createOk(input({ name: '\u200Fהיכל התרבות נתניה\u200F' }));

    expect(await getSupplier(db, city, id)).toMatchObject({ name: 'היכל התרבות נתניה' });
    expect((await listSupplierRevisions(db, city, id)).at(0)?.name).toBe('היכל התרבות נתניה');
  });

  it('rejects a name made only of format characters as required, writing nothing', async () => {
    expect(await createSupplier(db, city, input({ name: '\u200F' }))).toEqual({
      ok: false,
      reason: 'invalid',
      errors: { name: 'required' },
    });
    expect(await createSupplier(db, city, input({ name: '\u200B' }))).toMatchObject({ reason: 'invalid' });
    expect(await createSupplier(db, city, input({ name: '\u3164' }))).toEqual({
      ok: false,
      reason: 'invalid',
      errors: { name: 'required' },
    });
    expect(await listSuppliers(db, city)).toHaveLength(0);
  });
});

describe('control characters', () => {
  it('saves a supplier whose fields contain NUL, without the NUL', async () => {
    const id = await createOk(input({ name: 'ספק\u0000 עם תו אפס', address: 'רחוב\u0000 1', editorName: 'דנה\u0000' }));

    expect(await getSupplier(db, city, id)).toMatchObject({ name: 'ספק עם תו אפס', address: 'רחוב 1' });
    expect((await listSupplierRevisions(db, city, id)).at(0)?.editorName).toBe('דנה');
  });
});

describe('updateSupplier with an expectedVersion outside the version column', () => {
  it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, 2_147_483_648, Number.MAX_SAFE_INTEGER])(
    'returns conflict with the stored row for %s, changing nothing',
    async (expectedVersion) => {
      const id = await createOk(input());

      const result = await updateSupplier(db, city, id, expectedVersion, input({ name: 'שם אחר' }));

      expect(result).toMatchObject({ ok: false, reason: 'conflict', current: { id, name: 'היכל התרבות נתניה', version: 1 } });
      expect(await listSupplierRevisions(db, city, id)).toHaveLength(1);
    },
  );

  it('still accepts the largest version the column can hold', async () => {
    const id = await createOk(input());
    await db.execute(sql`UPDATE supplier SET version = 2147483646 WHERE id = ${id}::uuid`);

    const result = await updateSupplier(db, city, id, 2_147_483_646, input({ name: 'שם אחר' }));

    expect(result).toMatchObject({ ok: true, changed: true });
    expect(await getSupplier(db, city, id)).toMatchObject({ version: 2_147_483_647 });
  });

  it('returns not_found for an out-of-range version on a missing supplier', async () => {
    const missing = '30000000-0000-4000-8000-000000000099';
    expect(await updateSupplier(db, city, missing, 2_147_483_648, input())).toEqual({ ok: false, reason: 'not_found' });
  });
});
