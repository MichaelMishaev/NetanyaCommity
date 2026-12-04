import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db/client';
import * as schema from '@/db/schema';
import type { SaveResult, SupplierInput } from '@/server/contracts';
import {
  countRows,
  insertCategory,
  linkedCategoryIds,
  storedRevisionCategoryIds,
} from '@/test/categories';
import { getTestDb, resetDb } from '@/test/db';
import { ensureCategory, listCategories } from './categories';
import {
  createSupplier,
  getSupplier,
  insertSupplierWithRevision,
  listSupplierRevisions,
  listSuppliers,
  updateSupplier,
} from './service';

// Vendor types: the type list, and the save path that asks before a new type is created. Synthetic data only.

const db = getTestDb();

const cityA = '71000000-0000-4000-8000-000000000001';
const cityB = '71000000-0000-4000-8000-000000000002';
// Ids ascend in the opposite order of sort_order, so "sorted by id" and "sorted by sort_order" differ.
const sound = '71000000-0000-4000-8000-0000000000a3';
const light = '71000000-0000-4000-8000-0000000000a2';
const talan = '71000000-0000-4000-8000-0000000000a1';
const archived = '71000000-0000-4000-8000-0000000000a9';
const foreign = '71000000-0000-4000-8000-0000000000b1';

function input(overrides: Partial<SupplierInput> = {}): SupplierInput {
  return {
    name: 'ספק בדיקה', address: 'רחוב הבדיקה 1', phone: '09-8308811', editorName: '',
    note: '', categoryIds: [sound], newCategory: '', confirmedNewCategory: '',
    ...overrides,
  };
}

const confirmed = (name: string): Partial<SupplierInput> => ({ categoryIds: [], newCategory: name, confirmedNewCategory: name });

function idOf(result: SaveResult): string {
  expect(result).toMatchObject({ ok: true });
  if (!result.ok) throw new Error('Expected a saved vendor');
  return result.id;
}

async function counts() {
  return {
    suppliers: await countRows(db, 'supplier'),
    revisions: await countRows(db, 'supplier_revision'),
    types: await countRows(db, 'supplier_category'),
    links: await countRows(db, 'supplier_category_link'),
  };
}

/** Five types exist before any test saves. */
const untouched = { suppliers: 0, revisions: 0, types: 5, links: 0 };

async function typeNamed(name: string) {
  const types = await listCategories(db, cityA);
  return types.find((type) => type.name === name);
}

beforeEach(async () => {
  await resetDb(db);
  await db.insert(schema.municipality).values([
    { id: cityA, slug: 'types-a', name: 'עיר בדיקה א' },
    { id: cityB, slug: 'types-b', name: 'עיר בדיקה ב' },
  ]);
  await insertCategory(db, { id: sound, municipalityId: cityA, name: 'הגברה', sortOrder: 1 });
  await insertCategory(db, { id: light, municipalityId: cityA, name: 'תאורה', sortOrder: 2 });
  await insertCategory(db, { id: talan, municipalityId: cityA, name: 'ספקי תל״ן', sortOrder: 3 });
  await insertCategory(db, { id: archived, municipalityId: cityA, name: 'סוג שהוסתר', sortOrder: 4, status: 'archived' });
  await insertCategory(db, { id: foreign, municipalityId: cityB, name: 'סוג של עיר אחרת', sortOrder: 9 });
});

describe('listCategories', () => {
  it('returns the active types of the municipality by sort_order, with icon and hue', async () => {
    expect(await listCategories(db, cityA)).toEqual([
      { id: sound, name: 'הגברה', icon: 'bag', hue: 'amber' },
      { id: light, name: 'תאורה', icon: 'bag', hue: 'amber' },
      { id: talan, name: 'ספקי תל״ן', icon: 'bag', hue: 'amber' },
    ]);
  });

  it('orders equal sort_order by Hebrew name', async () => {
    await insertCategory(db, { id: '71000000-0000-4000-8000-0000000000c2', municipalityId: cityB, name: 'בב', sortOrder: 1 });
    await insertCategory(db, { id: '71000000-0000-4000-8000-0000000000c1', municipalityId: cityB, name: 'אא', sortOrder: 1 });

    expect((await listCategories(db, cityB)).map((type) => type.name)).toEqual(['אא', 'בב', 'סוג של עיר אחרת']);
  });
});

describe('ensureCategory', () => {
  const ensure = (name: string, city = cityA) => db.transaction((tx) => ensureCategory(tx, city, name));

  it('returns the existing active type with the same nameKey', async () => {
    expect(await ensure(' ספקי   תל"ן ')).toBe(talan);
    expect(await countRows(db, 'supplier_category')).toBe(5);
  });

  it('creates a missing type last, with the default icon and hue', async () => {
    const id = await ensure('סוג חדש');

    // The archived type holds sort_order 4: "current maximum + 1" counts it.
    const rows = await db.execute(
      sql`SELECT name, icon, hue, sort_order, status FROM supplier_category WHERE id = ${id}::uuid`,
    );
    expect([...rows]).toEqual([{ name: 'סוג חדש', icon: 'bag', hue: 'amber', sort_order: 5, status: 'active' }]);
  });

  it('returns null for a name held by an archived type, creating nothing', async () => {
    expect(await ensure('סוג שהוסתר')).toBeNull();
    expect(await countRows(db, 'supplier_category')).toBe(5);
  });

  it('is scoped to the municipality', async () => {
    const id = await ensure('הגברה', cityB);

    expect(id).not.toBe(sound);
    expect(await countRows(db, 'supplier_category')).toBe(6);
  });
});

describe('creating a new type through a vendor save', () => {
  it('asks before creating a new type and writes nothing', async () => {
    const result = await createSupplier(db, cityA, input({ newCategory: '  סוג חדש  ' }));

    expect(result).toEqual({ ok: false, reason: 'confirm_category', name: 'סוג חדש' });
    expect(await counts()).toEqual(untouched);
  });

  it('asks on an edit too, leaving the vendor as it was', async () => {
    const id = idOf(await createSupplier(db, cityA, input()));

    const result = await updateSupplier(db, cityA, id, 1, input({ name: 'שם אחר', newCategory: 'סוג חדש' }));

    expect(result).toEqual({ ok: false, reason: 'confirm_category', name: 'סוג חדש' });
    expect(await getSupplier(db, cityA, id)).toMatchObject({ name: 'ספק בדיקה', version: 1 });
    expect(await counts()).toEqual({ suppliers: 1, revisions: 1, types: 5, links: 1 });
  });

  it('creates the type with the vendor once confirmed', async () => {
    const id = idOf(await createSupplier(db, cityA, input(confirmed('סוג חדש'))));

    const created = await typeNamed('סוג חדש');
    expect(created).toMatchObject({ icon: 'bag', hue: 'amber' });
    expect((await listCategories(db, cityA)).at(-1)?.id).toBe(created?.id);
    expect(await linkedCategoryIds(db, id)).toEqual([created?.id]);
    expect(await storedRevisionCategoryIds(db, id, 1)).toEqual([created?.id]);
    expect(await counts()).toEqual({ suppliers: 1, revisions: 1, types: 6, links: 1 });
  });

  it('accepts a confirmation that differs only in quotes and spacing', async () => {
    const result = await createSupplier(
      db, cityA, input({ categoryIds: [], newCategory: 'חוג ת״ת', confirmedNewCategory: ' חוג   ת"ת ' }),
    );

    expect(result).toMatchObject({ ok: true });
    expect(await countRows(db, 'supplier_category')).toBe(6);
  });

  it('a name differing only in gershayim and spaces joins the existing type without asking', async () => {
    const id = idOf(await createSupplier(db, cityA, input({ categoryIds: [], newCategory: '  ספקי   תל"ן ' })));

    expect(await linkedCategoryIds(db, id)).toEqual([talan]);
    expect(await countRows(db, 'supplier_category')).toBe(5);
  });

  it('links a type once when it is both ticked and typed as new', async () => {
    const id = idOf(await createSupplier(db, cityA, input({ categoryIds: [sound], newCategory: 'הגברה' })));

    expect(await linkedCategoryIds(db, id)).toEqual([sound]);
    expect(await storedRevisionCategoryIds(db, id, 1)).toEqual([sound]);
  });

  it('a confirmation for another name asks again', async () => {
    const result = await createSupplier(
      db, cityA, input({ categoryIds: [], newCategory: 'סוג ששונה', confirmedNewCategory: 'סוג שאושר' }),
    );

    expect(result).toEqual({ ok: false, reason: 'confirm_category', name: 'סוג ששונה' });
    expect(await counts()).toEqual(untouched);
  });

  it('saves nothing when the confirmed name belongs to an archived type', async () => {
    const result = await createSupplier(db, cityA, input(confirmed('סוג שהוסתר')));

    expect(result.ok).toBe(false);
    expect(await counts()).toEqual(untouched);
  });

  it('a duplicate vendor name leaves no new type', async () => {
    const existing = idOf(await createSupplier(db, cityA, input()));

    const result = await createSupplier(db, cityA, input(confirmed('סוג חדש')));

    expect(result).toEqual({ ok: false, reason: 'duplicate', existingId: existing });
    expect(await counts()).toEqual({ suppliers: 1, revisions: 1, types: 5, links: 1 });
  });

  it('renaming into a duplicate leaves no new type and keeps the types', async () => {
    idOf(await createSupplier(db, cityA, input({ name: 'ספק תפוס' })));
    const id = idOf(await createSupplier(db, cityA, input()));

    const result = await updateSupplier(db, cityA, id, 1, input({ name: 'ספק תפוס', ...confirmed('סוג חדש') }));

    expect(result).toMatchObject({ ok: false, reason: 'duplicate' });
    expect(await linkedCategoryIds(db, id)).toEqual([sound]);
    expect(await countRows(db, 'supplier_category')).toBe(5);
  });

  it('a stale edit creates no type and changes no link', async () => {
    const id = idOf(await createSupplier(db, cityA, input()));
    idOf(await updateSupplier(db, cityA, id, 1, input({ categoryIds: [light] })));

    const result = await updateSupplier(db, cityA, id, 1, input(confirmed('סוג חדש')));

    expect(result).toMatchObject({ ok: false, reason: 'conflict', current: { version: 2, categoryIds: [light] } });
    expect(await linkedCategoryIds(db, id)).toEqual([light]);
    expect(await countRows(db, 'supplier_category')).toBe(5);
  });

  it('20 parallel saves naming the same confirmed new type create one type and 20 vendors', async () => {
    const results = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        createSupplier(db, cityA, input({ name: `ספק מקביל ${i}`, ...confirmed('סוג מקביל') })),
      ),
    );

    expect(results.filter((result) => result.ok)).toHaveLength(20);
    const created = await typeNamed('סוג מקביל');
    expect(created).toBeDefined();
    expect(await counts()).toEqual({ suppliers: 20, revisions: 20, types: 6, links: 20 });
    for (const result of results) {
      if (result.ok) expect(await linkedCategoryIds(db, result.id)).toEqual([created?.id]);
    }
  });
});

describe('refused type ids', () => {
  const refused: [string, string][] = [
    ['a type of another municipality', foreign],
    ['an archived type', archived],
    ['an id of no type', '71000000-0000-4000-8000-0000000000ff'],
    ['a value that is not an id', 'not-a-uuid'],
  ];

  it.each(refused)('refuses %s on a new vendor, writing nothing', async (_label, categoryId) => {
    const result = await createSupplier(db, cityA, input({ categoryIds: [sound, categoryId] }));

    expect(result).toEqual({ ok: false, reason: 'invalid', errors: { categories: 'unknown_category' } });
    expect(await counts()).toEqual(untouched);
  });

  it.each(refused)('refuses %s on an edit, changing nothing', async (_label, categoryId) => {
    const id = idOf(await createSupplier(db, cityA, input()));

    const result = await updateSupplier(db, cityA, id, 1, input({ categoryIds: [categoryId] }));

    expect(result).toEqual({ ok: false, reason: 'invalid', errors: { categories: 'unknown_category' } });
    expect(await getSupplier(db, cityA, id)).toMatchObject({ version: 1, categoryIds: [sound] });
    expect(await counts()).toEqual({ suppliers: 1, revisions: 1, types: 5, links: 1 });
  });
});

describe('note and types as part of the vendor', () => {
  it('stores category_ids sorted ascending and returns them by the types’ sort_order', async () => {
    const id = idOf(await createSupplier(db, cityA, input({ categoryIds: [light, talan, sound], note: ' הערה ' })));

    expect(await storedRevisionCategoryIds(db, id, 1)).toEqual([talan, light, sound]);
    const expected = { note: 'הערה', categoryIds: [sound, light, talan] };
    expect(await getSupplier(db, cityA, id)).toMatchObject(expected);
    expect(await listSuppliers(db, cityA)).toEqual([expect.objectContaining({ id, ...expected })]);
    expect(await listSupplierRevisions(db, cityA, id)).toEqual([expect.objectContaining(expected)]);
  });

  it('saving the same types in another order writes no revision', async () => {
    const id = idOf(await createSupplier(db, cityA, input({ categoryIds: [sound, light], note: 'הערה' })));

    const result = await updateSupplier(db, cityA, id, 1, input({ categoryIds: [light, sound, light], note: 'הערה' }));

    expect(result).toEqual({ ok: true, id, changed: false });
    expect(await getSupplier(db, cityA, id)).toMatchObject({ version: 1, categoryIds: [sound, light] });
    expect(await counts()).toEqual({ suppliers: 1, revisions: 1, types: 5, links: 2 });
  });

  it('changing only the types writes a revision holding them', async () => {
    const id = idOf(await createSupplier(db, cityA, input({ categoryIds: [sound] })));

    const result = await updateSupplier(db, cityA, id, 1, input({ categoryIds: [light, talan] }));

    expect(result).toEqual({ ok: true, id, changed: true });
    expect(await getSupplier(db, cityA, id)).toMatchObject({ version: 2, categoryIds: [light, talan] });
    expect(await linkedCategoryIds(db, id)).toEqual([talan, light]);
    expect(await storedRevisionCategoryIds(db, id, 2)).toEqual([talan, light]);
    expect(await storedRevisionCategoryIds(db, id, 1)).toEqual([sound]);
  });

  it('changing only the note writes a revision holding it', async () => {
    const id = idOf(await createSupplier(db, cityA, input()));

    const result = await updateSupplier(db, cityA, id, 1, input({ note: 'הערה חדשה' }));

    expect(result).toEqual({ ok: true, id, changed: true });
    expect(await listSupplierRevisions(db, cityA, id)).toEqual([
      expect.objectContaining({ revision: 2, note: 'הערה חדשה', categoryIds: [sound] }),
      expect.objectContaining({ revision: 1, note: null, categoryIds: [sound] }),
    ]);
  });

  it('insertSupplierWithRevision writes the details, links and revision together', async () => {
    const id = await db.transaction((tx) =>
      insertSupplierWithRevision(
        tx, cityA,
        { name: 'ספק ישיר', address: null, phone: null, note: 'הערה', categoryIds: [sound, light] },
        'ייבוא בדיקה',
      ),
    );

    expect(await linkedCategoryIds(db, id)).toEqual([light, sound]);
    expect(await storedRevisionCategoryIds(db, id, 1)).toEqual([light, sound]);
    expect(await getSupplier(db, cityA, id)).toMatchObject({ note: 'הערה', categoryIds: [sound, light] });
  });

  it('listSuppliers returns note and categoryIds without a query per vendor', async () => {
    let queries = 0;
    const client = postgres(process.env.TEST_DATABASE_URL ?? '', { onnotice: () => {} });
    const counted: Db = drizzle(client, { schema, logger: { logQuery: () => { queries += 1; } } });
    try {
      idOf(await createSupplier(db, cityA, input({ name: 'ספק א', note: 'א', categoryIds: [sound, light] })));
      await listSuppliers(counted, cityA);
      const forOne = queries;

      for (const name of ['ספק ב', 'ספק ג', 'ספק ד', 'ספק ה', 'ספק ו']) {
        idOf(await createSupplier(db, cityA, input({ name, categoryIds: [talan] })));
      }
      queries = 0;
      const listed = await listSuppliers(counted, cityA);

      expect(forOne).toBeGreaterThan(0);
      expect(queries).toBe(forOne);
      expect(listed).toHaveLength(6);
      expect(listed.find((vendor) => vendor.name === 'ספק א')).toMatchObject({ note: 'א', categoryIds: [sound, light] });
      expect(listed.find((vendor) => vendor.name === 'ספק ו')).toMatchObject({ note: null, categoryIds: [talan] });
    } finally {
      await client.end();
    }
  });
});
