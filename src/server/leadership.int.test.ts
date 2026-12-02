import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { academicYear, committee, membership, municipality, person } from '@/db/schema';
import { getTestDb, resetDb } from '@/test/db';
import { getCitywideLeadership } from './leadership';
import { resolveMunicipality } from './municipality';

const db = getTestDb();

const cityA = '20000000-0000-4000-8000-000000000001';
const cityB = '20000000-0000-4000-8000-000000000002';
const currentYear = '20000000-0000-4000-8000-000000000011';
const pastYear = '20000000-0000-4000-8000-000000000012';
const citywide = '20000000-0000-4000-8000-000000000021';

async function seedCity(): Promise<void> {
  await db.insert(municipality).values([
    { id: cityA, slug: 'leadership-a', name: 'עיר א' },
    { id: cityB, slug: 'leadership-b', name: 'עיר ב' },
  ]);
  await db.insert(academicYear).values([
    { id: pastYear, municipalityId: cityA, label: 'שנה קודמת', startsOn: '2025-09-01', endsOn: '2026-08-31', isCurrent: false },
    { id: currentYear, municipalityId: cityA, label: 'שנה נוכחית', startsOn: '2026-09-01', endsOn: '2027-08-31', isCurrent: true },
  ]);
  await db.insert(committee).values({
    id: citywide,
    municipalityId: cityA,
    academicYearId: currentYear,
    scope: 'citywide',
    name: 'הנהגה לבדיקה',
  });
}

async function addMember(
  fullName: string,
  positionTitle: string,
  sortOrder: number,
  options: { committeeId?: string; status?: 'active' | 'former' } = {},
): Promise<string> {
  const [created] = await db.insert(person).values({ municipalityId: cityA, fullName }).returning({ id: person.id });
  if (!created) throw new Error('person insert returned no row');
  const [row] = await db
    .insert(membership)
    .values({
      committeeId: options.committeeId ?? citywide,
      personId: created.id,
      positionTitle,
      sortOrder,
      status: options.status ?? 'active',
    })
    .returning({ id: membership.id });
  if (!row) throw new Error('membership insert returned no row');
  return row.id;
}

beforeEach(async () => {
  await resetDb(db);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('getCitywideLeadership', () => {
  it('returns the committee, the current year and the active members in sort_order', async () => {
    await seedCity();
    const third = await addMember('חברה שלישית', 'תפקיד ג', 3);
    const first = await addMember('חבר ראשון', 'תפקיד א', 1);
    const second = await addMember('חברה שנייה', 'תפקיד ב', 2);

    expect(await getCitywideLeadership(db, cityA)).toEqual({
      committeeName: 'הנהגה לבדיקה',
      academicYearLabel: 'שנה נוכחית',
      members: [
        { id: first, fullName: 'חבר ראשון', positionTitle: 'תפקיד א' },
        { id: second, fullName: 'חברה שנייה', positionTitle: 'תפקיד ב' },
        { id: third, fullName: 'חברה שלישית', positionTitle: 'תפקיד ג' },
      ],
    });
  });

  it('leaves out former members', async () => {
    await seedCity();
    await addMember('חבר פעיל', 'תפקיד א', 1);
    await addMember('חברה לשעבר', 'תפקיד ב', 2, { status: 'former' });

    const leadership = await getCitywideLeadership(db, cityA);
    expect(leadership?.members.map((member) => member.fullName)).toEqual(['חבר פעיל']);
  });

  it('ignores committees of other years and school committees', async () => {
    await seedCity();
    const pastCommittee = '20000000-0000-4000-8000-000000000022';
    const schoolCommittee = '20000000-0000-4000-8000-000000000023';
    await db.insert(committee).values([
      { id: pastCommittee, municipalityId: cityA, academicYearId: pastYear, scope: 'citywide', name: 'הנהגה קודמת' },
      { id: schoolCommittee, municipalityId: cityA, academicYearId: currentYear, scope: 'school', name: 'ועד בית ספר' },
    ]);
    await addMember('חבר בשנה קודמת', 'תפקיד', 1, { committeeId: pastCommittee });
    await addMember('חבר ועד בית ספר', 'תפקיד', 1, { committeeId: schoolCommittee });
    await addMember('חבר נוכחי', 'תפקיד', 1);

    const leadership = await getCitywideLeadership(db, cityA);
    expect(leadership?.committeeName).toBe('הנהגה לבדיקה');
    expect(leadership?.members.map((member) => member.fullName)).toEqual(['חבר נוכחי']);
  });

  it('gives an empty member list for a committee with no members', async () => {
    await seedCity();
    expect(await getCitywideLeadership(db, cityA)).toEqual({
      committeeName: 'הנהגה לבדיקה',
      academicYearLabel: 'שנה נוכחית',
      members: [],
    });
  });

  it('gives null without a current academic year', async () => {
    await seedCity();
    expect(await getCitywideLeadership(db, cityB)).toBeNull();
  });

  it('gives null when the municipality has years but none is current, even with a staffed citywide committee', async () => {
    await seedCity();
    const yearB1 = '20000000-0000-4000-8000-000000000031';
    const committeeB = '20000000-0000-4000-8000-000000000032';
    await db.insert(academicYear).values([
      { id: yearB1, municipalityId: cityB, label: 'שנה א', startsOn: '2025-09-01', endsOn: '2026-08-31', isCurrent: false },
      { municipalityId: cityB, label: 'שנה ב', startsOn: '2026-09-01', endsOn: '2027-08-31', isCurrent: false },
    ]);
    // Without this committee and member the test would pass even if the is_current filter were missing.
    await db.insert(committee).values({
      id: committeeB,
      municipalityId: cityB,
      academicYearId: yearB1,
      scope: 'citywide',
      name: 'הנהגה של שנה שאינה נוכחית',
    });
    const [memberB] = await db.insert(person).values({ municipalityId: cityB, fullName: 'חבר בעיר ב' }).returning({ id: person.id });
    if (!memberB) throw new Error('person insert returned no row');
    await db.insert(membership).values({ committeeId: committeeB, personId: memberB.id, positionTitle: 'תפקיד', sortOrder: 1 });

    expect(await getCitywideLeadership(db, cityB)).toBeNull();
  });

  it("leaves out a member whose person belongs to another municipality", async () => {
    await seedCity();
    await addMember('חבר מקומי', 'תפקיד א', 1);
    const [stranger] = await db.insert(person).values({ municipalityId: cityB, fullName: 'אדם מעיר אחרת' }).returning({ id: person.id });
    if (!stranger) throw new Error('person insert returned no row');
    await db.insert(membership).values({ committeeId: citywide, personId: stranger.id, positionTitle: 'תפקיד ב', sortOrder: 2 });

    const leadership = await getCitywideLeadership(db, cityA);
    expect(leadership?.members.map((member) => member.fullName)).toEqual(['חבר מקומי']);
  });

  it('gives null when the current year has no citywide committee', async () => {
    await seedCity();
    await db.insert(academicYear).values({
      municipalityId: cityB,
      label: 'שנה נוכחית',
      startsOn: '2026-09-01',
      endsOn: '2027-08-31',
      isCurrent: true,
    });
    expect(await getCitywideLeadership(db, cityB)).toBeNull();
  });
});

describe('resolveMunicipality', () => {
  it('finds the municipality named by MUNICIPALITY_SLUG', async () => {
    await seedCity();
    vi.stubEnv('MUNICIPALITY_SLUG', 'leadership-b');
    expect(await resolveMunicipality(db)).toEqual({ id: cityB, slug: 'leadership-b', name: 'עיר ב' });
  });

  it("defaults to 'netanya'", async () => {
    await db.insert(municipality).values({ id: cityA, slug: 'netanya', name: 'עיר ברירת מחדל' });
    vi.stubEnv('MUNICIPALITY_SLUG', undefined);
    expect(process.env.MUNICIPALITY_SLUG).toBeUndefined();
    expect(await resolveMunicipality(db)).toEqual({ id: cityA, slug: 'netanya', name: 'עיר ברירת מחדל' });
  });

  it("treats an empty MUNICIPALITY_SLUG as unset", async () => {
    await db.insert(municipality).values({ id: cityA, slug: 'netanya', name: 'עיר ברירת מחדל' });
    vi.stubEnv('MUNICIPALITY_SLUG', '');
    expect(await resolveMunicipality(db)).toMatchObject({ id: cityA, slug: 'netanya' });
  });

  it('throws when no municipality has the slug', async () => {
    await seedCity();
    vi.stubEnv('MUNICIPALITY_SLUG', 'no-such-city');
    await expect(resolveMunicipality(db)).rejects.toThrow('municipality not found');
  });
});
