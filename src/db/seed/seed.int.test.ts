import { asc, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { academicYear, committee, membership, municipality, person, supplier, supplierRevision } from '@/db/schema';
import { getCitywideLeadership } from '@/server/leadership';
import { listSupplierRevisions, listSuppliers, updateSupplier } from '@/server/suppliers/service';
import { getTestDb, resetDb } from '@/test/db';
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
    { name: 'ספק בדיקה א', address: 'רחוב א 1', phone: '09-8308811' },
    { name: 'ספק בדיקה ב', address: null, phone: '0533202289' },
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
  };
}

async function municipalityId(): Promise<string> {
  const [row] = await db.select({ id: municipality.id }).from(municipality).where(eq(municipality.slug, data.municipality.slug));
  if (!row) throw new Error('seeded municipality not found');
  return row.id;
}

const NOTHING_INSERTED = { municipality: false, academicYear: false, committee: false, memberships: 0, suppliers: 0 };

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
      suppliers: [...data.suppliers, { name: 'ספק עם טלפון שגוי', address: null, phone: '533202289' }],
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
