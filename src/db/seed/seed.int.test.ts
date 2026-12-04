import { asc, eq, sql } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { academicYear, committee, membership, municipality, person, supplier, supplierRevision } from '@/db/schema';
import { getCitywideLeadership } from '@/server/leadership';
import { listSupplierRevisions, listSuppliers, updateSupplier } from '@/server/suppliers/service';
import { countRows } from '@/test/categories';
import { getTestDb, resetDb } from '@/test/db';
import { realData } from './data';
import { seed } from './seed';
import type { SeedData } from './types';

const db = getTestDb();

/** Synthetic data only. */
const data: SeedData = {
  municipality: { slug: 'seed-city', name: 'עיר בדיקה' },
  academicYear: { label: 'שנת בדיקה', startsOn: '2026-09-01', endsOn: '2027-08-31' },
  citywideCommittee: {
    name: 'הנהגה לבדיקה',
    members: [
      { fullName: 'חבר ראשון', positionTitle: 'תפקיד ראשון' },
      { fullName: 'חברה שנייה', positionTitle: 'תפקיד שני' },
      { fullName: 'חבר שלישי', positionTitle: 'תפקיד שלישי' },
    ],
  },
  suppliers: [
    { name: 'ספק בדיקה א', address: 'רחוב א 1', phone: '09-8308811', note: null },
    { name: 'ספק בדיקה ב', address: null, phone: '0533202289', note: null },
  ],
  categories: [
    { name: 'סוג בדיקה ג', icon: 'building', hue: 'sky' },
    { name: 'סוג בדיקה א', icon: 'camera', hue: 'coral' },
    { name: 'סוג בדיקה ב', icon: 'speaker', hue: 'amber' },
  ],
  importEditorName: 'ייבוא בדיקה',
};

async function rowCounts(): Promise<Record<string, number>> {
  return {
    municipality: await db.$count(municipality),
    academicYear: await db.$count(academicYear),
    committee: await db.$count(committee),
    person: await db.$count(person),
    membership: await db.$count(membership),
    supplier: await db.$count(supplier),
    supplierRevision: await db.$count(supplierRevision),
    supplierCategory: await countRows(db, 'supplier_category'),
    supplierCategoryLink: await countRows(db, 'supplier_category_link'),
  };
}

async function municipalityId(): Promise<string> {
  const [row] = await db.select({ id: municipality.id }).from(municipality).where(eq(municipality.slug, data.municipality.slug));
  if (!row) throw new Error('seeded municipality not found');
  return row.id;
}

const NOTHING_INSERTED = { municipality: false, academicYear: false, committee: false, memberships: 0, suppliers: 0, categories: 0 };

beforeEach(async () => {
  await resetDb(db);
});

describe('seed', () => {
  it('inserts everything on the first run', async () => {
    expect(await seed(db, data)).toEqual({
      municipality: true,
      academicYear: true,
      committee: true,
      memberships: 3,
      suppliers: 2,
      categories: 3,
    });

    const cityId = await municipalityId();
    const [year] = await db.select().from(academicYear).where(eq(academicYear.municipalityId, cityId));
    expect(year).toMatchObject({ label: 'שנת בדיקה', startsOn: '2026-09-01', endsOn: '2027-08-31', isCurrent: true });

    const leadership = await getCitywideLeadership(db, cityId);
    expect(leadership).toMatchObject({ committeeName: 'הנהגה לבדיקה', academicYearLabel: 'שנת בדיקה' });
    expect(leadership?.members.map(({ fullName, positionTitle }) => ({ fullName, positionTitle }))).toEqual(
      data.citywideCommittee.members,
    );
    const memberships = await db.select().from(membership).orderBy(asc(membership.sortOrder));
    expect(memberships.every((row) => row.effectiveFrom === null && row.status === 'active')).toBe(true);

    const suppliers = await listSuppliers(db, cityId);
    expect(suppliers.map(({ name, address, phone }) => ({ name, address, phone }))).toEqual([
      { name: 'ספק בדיקה א', address: 'רחוב א 1', phone: '09-8308811' },
      { name: 'ספק בדיקה ב', address: null, phone: '053-3202289' },
    ]);
    for (const { id, name } of suppliers) {
      const revisions = await listSupplierRevisions(db, cityId, id);
      expect(revisions).toHaveLength(1);
      expect(revisions.at(0)).toMatchObject({ revision: 1, action: 'create', name, editorName: 'ייבוא בדיקה' });
    }
  });

  it('inserts nothing on a second run', async () => {
    await seed(db, data);
    const before = await rowCounts();

    expect(await seed(db, data)).toEqual(NOTHING_INSERTED);
    expect(await rowCounts()).toEqual(before);
  });

  it('never re-adds or overwrites what was edited since', async () => {
    await seed(db, data);
    const cityId = await municipalityId();
    const [renamed] = await listSuppliers(db, cityId);
    if (!renamed) throw new Error('expected a seeded supplier');
    const update = await updateSupplier(db, cityId, renamed.id, 1, {
      name: 'שם חדש לספק',
      address: renamed.address ?? '',
      phone: renamed.phone ?? '',
      editorName: '',
      note: '',
      categoryIds: [],
      // Same name as a seeded type: joins it, without a question.
      newCategory: 'סוג בדיקה א',
      confirmedNewCategory: '',
    });
    expect(update).toMatchObject({ ok: true, changed: true });
    await db.update(membership).set({ status: 'former' }).where(eq(membership.sortOrder, 1));
    const before = await rowCounts();

    expect(await seed(db, data)).toEqual(NOTHING_INSERTED);
    expect(await rowCounts()).toEqual(before);
    const names = (await listSuppliers(db, cityId)).map((row) => row.name);
    expect(names).toContain('שם חדש לספק');
    expect(names).not.toContain(renamed.name);
    const leadership = await getCitywideLeadership(db, cityId);
    expect(leadership?.members.map((member) => member.fullName)).toEqual(['חברה שנייה', 'חבר שלישי']);
  });

  it('rejects an invalid seed phone and writes nothing', async () => {
    const invalid: SeedData = {
      ...data,
      suppliers: [...data.suppliers, { name: 'ספק עם טלפון שגוי', address: null, phone: '533202289', note: null }],
    };

    await expect(seed(db, invalid)).rejects.toThrow(/ספק עם טלפון שגוי/);
    expect(Object.values(await rowCounts()).every((count) => count === 0)).toBe(true);
  });

  it('adds its year as not current when the municipality already has a current year', async () => {
    const [city] = await db
      .insert(municipality)
      .values({ slug: data.municipality.slug, name: 'שם שנערך' })
      .returning({ id: municipality.id });
    if (!city) throw new Error('municipality insert returned no row');
    await db.insert(academicYear).values({
      municipalityId: city.id,
      label: 'שנה אחרת',
      startsOn: '2027-09-01',
      endsOn: '2028-08-31',
      isCurrent: true,
    });

    expect(await seed(db, data)).toMatchObject({ municipality: false, academicYear: true });
    const years = await db.select().from(academicYear).orderBy(asc(academicYear.startsOn));
    expect(years.map(({ label, isCurrent }) => ({ label, isCurrent }))).toEqual([
      { label: 'שנת בדיקה', isCurrent: false },
      { label: 'שנה אחרת', isCurrent: true },
    ]);
    const [kept] = await db.select({ name: municipality.name }).from(municipality);
    expect(kept?.name).toBe('שם שנערך');
  });
});

describe('seed: vendor types', () => {
  async function storedTypes() {
    return db.execute<{ name: string; icon: string; hue: string; sort_order: number; status: string }>(
      sql`SELECT name, icon, hue, sort_order, status FROM supplier_category ORDER BY sort_order`,
    );
  }

  it('inserts the types in order with icon and hue', async () => {
    await seed(db, data);

    const rows = [...(await storedTypes())];
    expect(rows.map(({ name, icon, hue, status }) => ({ name, icon, hue, status }))).toEqual(
      data.categories.map((category) => ({ ...category, status: 'active' })),
    );
    const orders = rows.map((row) => row.sort_order);
    expect(new Set(orders).size).toBe(3);
  });

  it('gives seeded vendors no note and no types', async () => {
    await seed(db, data);

    const suppliers = await listSuppliers(db, await municipalityId());
    expect(suppliers.map(({ note, categoryIds }) => ({ note, categoryIds }))).toEqual([
      { note: null, categoryIds: [] },
      { note: null, categoryIds: [] },
    ]);
  });

  it('a second run inserts no type', async () => {
    await seed(db, data);

    expect(await seed(db, data)).toMatchObject({ categories: 0 });
    expect(await countRows(db, 'supplier_category')).toBe(3);
  });

  it('adds missing types to a database that already has vendors, leaving the vendors alone', async () => {
    await seed(db, { ...data, categories: data.categories.slice(0, 1) });
    const vendors = await db.select().from(supplier).orderBy(asc(supplier.name));

    expect(await seed(db, data)).toEqual({ ...NOTHING_INSERTED, categories: 2 });

    expect(await countRows(db, 'supplier_category')).toBe(3);
    expect(await db.select().from(supplier).orderBy(asc(supplier.name))).toEqual(vendors);
    expect([...(await storedTypes())].map((row) => row.name)).toEqual(data.categories.map((category) => category.name));
  });

  it('does not add a type whose name differs only in quotes and spacing from a stored one', async () => {
    await seed(db, { ...data, categories: [{ name: 'ספקי תל״ן', icon: 'star', hue: 'coral' }] });

    expect(await seed(db, { ...data, categories: [{ name: ' ספקי  תל"ן ', icon: 'star', hue: 'coral' }] })).toMatchObject({
      categories: 0,
    });
    expect(await countRows(db, 'supplier_category')).toBe(1);
  });

  it('the real data lists the nine types in the spreadsheet order', () => {
    expect(realData.categories.map(({ name, icon, hue }) => [name, icon, hue])).toEqual([
      ['מתנ״סים ואולמות', 'building', 'sky'],
      ['צלמים ומגנטים', 'camera', 'coral'],
      ['הגברה', 'speaker', 'amber'],
      ['תאורה', 'bulb', 'sun'],
      ['ספר מחזור', 'book', 'sky'],
      ['הפנינג ומתנפחים', 'balloon', 'lime'],
      ['אוכל וקייטרינג', 'utensils', 'amber'],
      ['סופגניות', 'donut', 'sun'],
      ['ספקי תל״ן', 'star', 'coral'],
    ]);
    expect(realData.suppliers.every((vendor) => vendor.note === null)).toBe(true);
  });
});
