import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { academicYear, committee, membership, municipality, person, school } from '@/db/schema';
import { nameKey } from '@/lib/name-key';
import { getTestDb, resetDb } from '@/test/db';
import { listPublicSchools } from './schools';

const db = getTestDb();

const cityA = '50000000-0000-4000-8000-000000000001';
const cityB = '50000000-0000-4000-8000-000000000002';
const currentA = '50000000-0000-4000-8000-000000000011';
const pastA = '50000000-0000-4000-8000-000000000012';
const currentB = '50000000-0000-4000-8000-000000000013';

// Synthetic data only.
beforeEach(async () => {
  await resetDb(db);
  await db.insert(municipality).values([
    { id: cityA, slug: 'public-schools-a', name: 'עיר א' },
    { id: cityB, slug: 'public-schools-b', name: 'עיר ב' },
  ]);
  const dates = { startsOn: '2026-09-01', endsOn: '2027-08-31' };
  await db.insert(academicYear).values([
    { id: currentA, municipalityId: cityA, label: 'שנה נוכחית', ...dates, isCurrent: true },
    { id: pastA, municipalityId: cityA, label: 'שנה קודמת', startsOn: '2025-09-01', endsOn: '2026-08-31' },
    { id: currentB, municipalityId: cityB, label: 'שנה נוכחית', ...dates, isCurrent: true },
  ]);
});

async function seedSchool(name: string, options: { municipalityId?: string; status?: 'active' | 'archived' } = {}) {
  const [row] = await db
    .insert(school)
    .values({ municipalityId: options.municipalityId ?? cityA, name, nameKey: nameKey(name), status: options.status ?? 'active' })
    .returning({ id: school.id });
  if (!row) throw new Error('school insert returned no row');
  return row.id;
}

type ChairOptions = { municipalityId?: string; yearId?: string; status?: 'active' | 'former'; personCity?: string };

/** A school committee (created once per school and year) with one membership. */
async function seedChair(schoolId: string, fullName: string, options: ChairOptions = {}): Promise<void> {
  const municipalityId = options.municipalityId ?? cityA;
  const yearId = options.yearId ?? currentA;
  const existing = (await db.select().from(committee).where(eq(committee.schoolId, schoolId))).find(
    (entry) => entry.academicYearId === yearId,
  );
  const [found] = existing
    ? [existing]
    : await db
        .insert(committee)
        .values({ municipalityId, academicYearId: yearId, schoolId, scope: 'school', name: 'ועד לבדיקה' })
        .returning();
  const [created] = await db
    .insert(person)
    .values({ municipalityId: options.personCity ?? municipalityId, fullName })
    .returning();
  if (!found || !created) throw new Error('chair insert returned no row');
  const former = options.status === 'former';
  await db.insert(membership).values({
    committeeId: found.id,
    personId: created.id,
    positionTitle: `תפקיד של ${fullName}`,
    status: options.status ?? 'active',
    effectiveTo: former ? '2026-10-01' : null,
  });
}

describe('listPublicSchools', () => {
  it('is empty with no schools', async () => {
    expect(await listPublicSchools(db, cityA)).toEqual([]);
  });

  it('gives each active school with the name and position of its current chairperson, and nothing else', async () => {
    const withChair = await seedSchool('אלון לבדיקה');
    const without = await seedSchool('ברוש לבדיקה');
    await seedChair(withChair, 'יו״ר קודם', { status: 'former' });
    await seedChair(withChair, 'יו״ר נוכחית');

    expect(await listPublicSchools(db, cityA)).toEqual([
      { id: withChair, name: 'אלון לבדיקה', chair: { fullName: 'יו״ר נוכחית', positionTitle: 'תפקיד של יו״ר נוכחית' } },
      { id: without, name: 'ברוש לבדיקה', chair: null },
    ]);
  });

  it('gives no chair from a past year, an ended term or a person of another municipality', async () => {
    const past = await seedSchool('א לבדיקה');
    const ended = await seedSchool('ב לבדיקה');
    const stranger = await seedSchool('ג לבדיקה');
    await seedChair(past, 'מהשנה שעברה', { yearId: pastA });
    await seedChair(ended, 'סיימה', { status: 'former' });
    await seedChair(stranger, 'מעיר אחרת', { personCity: cityB });

    expect((await listPublicSchools(db, cityA)).map((entry) => [entry.id, entry.chair])).toEqual([
      [past, null],
      [ended, null],
      [stranger, null],
    ]);
  });

  it('leaves out archived schools and other municipalities', async () => {
    const shown = await seedSchool('מוצג לבדיקה');
    const archived = await seedSchool('בארכיון לבדיקה', { status: 'archived' });
    const foreign = await seedSchool('של עיר ב', { municipalityId: cityB });
    await seedChair(archived, 'יו״ר בארכיון');
    await seedChair(foreign, 'יו״ר זר', { municipalityId: cityB, yearId: currentB });

    expect((await listPublicSchools(db, cityA)).map((entry) => entry.id)).toEqual([shown]);
    expect((await listPublicSchools(db, cityB)).map((entry) => entry.id)).toEqual([foreign]);
  });

  it('sorts by name with the Hebrew collation, not by code point', async () => {
    // Code points put the final kaf (ך) before kaf (כ); Hebrew order treats them as one letter.
    for (const name of ['תמר', 'מך ת', 'אלון', 'מכ א']) await seedSchool(name);
    expect((await listPublicSchools(db, cityA)).map((entry) => entry.name)).toEqual(['אלון', 'מכ א', 'מך ת', 'תמר']);
  });

  it('still lists the schools, with no chairs, when there is no current year', async () => {
    const id = await seedSchool('אלון לבדיקה');
    await seedChair(id, 'יו״ר לבדיקה');
    await db.update(academicYear).set({ isCurrent: false }).where(eq(academicYear.id, currentA));
    expect(await listPublicSchools(db, cityA)).toEqual([{ id, name: 'אלון לבדיקה', chair: null }]);
  });
});
