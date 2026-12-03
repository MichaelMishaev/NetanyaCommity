import { asc, eq, sql } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { academicYear, auditLog, committee, membership, municipality, person, school } from '@/db/schema';
import { nameKey } from '@/lib/name-key';
import type { SchoolResult } from '@/server/contracts';
import { getCitywideLeadership } from '@/server/leadership';
import { listPublicSchools } from '@/server/schools';
import { getTestDb, resetDb } from '@/test/db';
import {
  addChair,
  addSchool,
  endChair,
  getAdminSchool,
  listAdminSchools,
  renameSchool,
  replaceChair,
  setSchoolArchived,
  updateChair,
} from './service';

const db = getTestDb();

// Synthetic data only.
const cityA = '60000000-0000-4000-8000-000000000001';
const cityB = '60000000-0000-4000-8000-000000000002';
const currentA = '60000000-0000-4000-8000-000000000011';
const pastA = '60000000-0000-4000-8000-000000000012';
const currentB = '60000000-0000-4000-8000-000000000013';
const citywideA = '60000000-0000-4000-8000-000000000021';
const UNKNOWN = '60000000-0000-4000-8000-0000000000ff';

const TODAY = '2026-12-03';
const YEAR_START = '2026-09-01';
const INPUT = { fullName: 'שם חדש לבדיקה', positionTitle: 'תפקיד חדש' };
const NEXT = { fullName: 'יו״ר מחליפה לבדיקה', positionTitle: 'תפקיד המחליפה' };
const NOT_FOUND: SchoolResult = { ok: false, reason: 'not_found' };
const OCCUPIED: SchoolResult = { ok: false, reason: 'occupied' };
const DUPLICATE: SchoolResult = { ok: false, reason: 'invalid', errors: { name: 'duplicate' } };
const BAD_IDS = ['', 'not-a-uuid', '1', "' OR '1'='1", UNKNOWN, `${UNKNOWN}-extra`, 'abc\u0000'];

beforeEach(async () => {
  await resetDb(db);
  await db.insert(municipality).values([
    { id: cityA, slug: 'admin-schools-a', name: 'עיר א' },
    { id: cityB, slug: 'admin-schools-b', name: 'עיר ב' },
  ]);
  const dates = { startsOn: YEAR_START, endsOn: '2027-08-31' };
  await db.insert(academicYear).values([
    { id: currentA, municipalityId: cityA, label: 'שנה נוכחית', ...dates, isCurrent: true },
    { id: pastA, municipalityId: cityA, label: 'שנה קודמת', startsOn: '2025-09-01', endsOn: '2026-08-31' },
    { id: currentB, municipalityId: cityB, label: 'שנה נוכחית', ...dates, isCurrent: true },
  ]);
  await db
    .insert(committee)
    .values({ id: citywideA, municipalityId: cityA, academicYearId: currentA, scope: 'citywide', name: 'הנהגה לבדיקה' });
});

async function seedSchool(name: string, options: { municipalityId?: string; status?: 'active' | 'archived' } = {}) {
  const [row] = await db
    .insert(school)
    .values({ municipalityId: options.municipalityId ?? cityA, name, nameKey: nameKey(name), status: options.status ?? 'active' })
    .returning({ id: school.id });
  if (!row) throw new Error('school insert returned no row');
  return row.id;
}

async function seedCommittee(schoolId: string, municipalityId = cityA, yearId = currentA): Promise<string> {
  const found = (await db.select().from(committee).where(eq(committee.schoolId, schoolId))).find(
    (entry) => entry.academicYearId === yearId,
  );
  if (found) return found.id;
  const [row] = await db
    .insert(committee)
    .values({ municipalityId, academicYearId: yearId, schoolId, scope: 'school', name: 'ועד לבדיקה' })
    .returning({ id: committee.id });
  if (!row) throw new Error('committee insert returned no row');
  return row.id;
}

type ChairOptions = {
  committeeId?: string;
  municipalityId?: string;
  yearId?: string;
  status?: 'active' | 'former';
  effectiveFrom?: string | null;
  effectiveTo?: string | null;
  personId?: string;
};

/** A membership written directly, in the school's committee of the year unless `committeeId` says otherwise. */
async function seedChair(schoolId: string | null, fullName: string, options: ChairOptions = {}): Promise<string> {
  const municipalityId = options.municipalityId ?? cityA;
  const committeeId =
    options.committeeId ?? (await seedCommittee(schoolId as string, municipalityId, options.yearId ?? currentA));
  let personId = options.personId;
  if (!personId) {
    const [created] = await db.insert(person).values({ municipalityId, fullName }).returning({ id: person.id });
    if (!created) throw new Error('person insert returned no row');
    personId = created.id;
  }
  const status = options.status ?? 'active';
  const [row] = await db
    .insert(membership)
    .values({
      committeeId,
      personId,
      positionTitle: `תפקיד של ${fullName}`,
      status,
      effectiveFrom: options.effectiveFrom ?? null,
      effectiveTo: options.effectiveTo ?? (status === 'former' ? '2026-10-01' : null),
    })
    .returning({ id: membership.id });
  if (!row) throw new Error('membership insert returned no row');
  return row.id;
}

/** Every membership with its person's name, in a stable order. */
function memberships() {
  return db
    .select({
      id: membership.id,
      committeeId: membership.committeeId,
      personId: membership.personId,
      fullName: person.fullName,
      positionTitle: membership.positionTitle,
      status: membership.status,
      effectiveFrom: membership.effectiveFrom,
      effectiveTo: membership.effectiveTo,
    })
    .from(membership)
    .innerJoin(person, eq(person.id, membership.personId))
    .orderBy(asc(membership.id));
}

const schools = () => db.select().from(school).orderBy(asc(school.id));
const committees = () => db.select().from(committee).orderBy(asc(committee.id));
const audits = () => db.select().from(auditLog).orderBy(asc(auditLog.createdAt));

/** Equal snapshots mean nothing changed. */
async function snapshot() {
  return {
    schools: await schools(),
    committees: await committees(),
    memberships: await memberships(),
    people: await db.$count(person),
    audits: await audits(),
  };
}

async function row(id: string) {
  const found = (await memberships()).find((entry) => entry.id === id);
  if (!found) throw new Error(`No membership ${id}`);
  return found;
}

async function schoolRow(id: string) {
  const found = (await schools()).find((entry) => entry.id === id);
  if (!found) throw new Error(`No school ${id}`);
  return found;
}

const committeesOf = async (schoolId: string) => (await committees()).filter((entry) => entry.schoolId === schoolId);

async function activeChairs(schoolId: string) {
  const ids = (await committeesOf(schoolId)).filter((entry) => entry.academicYearId === currentA).map((entry) => entry.id);
  return (await memberships()).filter((entry) => ids.includes(entry.committeeId) && entry.status === 'active');
}

function idFrom(result: SchoolResult): string {
  expect(result).toMatchObject({ ok: true, changed: true });
  if (!result.ok) throw new Error('Expected a successful save');
  return result.id;
}

const changedCount = (results: SchoolResult[]) => results.filter((result) => result.ok && result.changed).length;

async function expectOneAudit(action: string, targetType: 'school' | 'membership', targetId: string) {
  const rows = await audits();
  expect(rows).toHaveLength(1);
  const [entry] = rows;
  if (!entry) throw new Error('No audit row');
  expect(entry).toMatchObject({ municipalityId: cityA, actor: 'admin', action, targetType, targetId });
  return entry;
}

async function dropAuditBlocker(): Promise<void> {
  await db.execute(sql`DROP TRIGGER IF EXISTS test_block_audit ON audit_log`);
  await db.execute(sql`DROP FUNCTION IF EXISTS test_block_audit()`);
}

/** Makes the audit insert fail: every one, or only those of one action. */
async function blockAudit(action?: 'membership.add' | 'membership.end'): Promise<void> {
  await dropAuditBlocker();
  await db.execute(sql`
    CREATE FUNCTION test_block_audit() RETURNS trigger LANGUAGE plpgsql
    AS $$ BEGIN RAISE EXCEPTION 'audit blocked by the test'; END $$
  `);
  const when = action ? sql.raw(`WHEN (NEW.action = '${action}')`) : sql``;
  await db.execute(
    sql`CREATE TRIGGER test_block_audit BEFORE INSERT ON audit_log FOR EACH ROW ${when} EXECUTE FUNCTION test_block_audit()`,
  );
}

describe('the schema', () => {
  it('makes a school active by default', async () => {
    const [created] = await db.insert(school).values({ municipalityId: cityA, name: 'א', nameKey: 'א' }).returning();
    expect(created).toMatchObject({ status: 'active' });
    expect(created?.createdAt).toBeInstanceOf(Date);
  });

  it('refuses a second school with the same key in a municipality, and allows it in another', async () => {
    await seedSchool('אלון');
    await expect(seedSchool('אלון')).rejects.toThrow();
    await expect(seedSchool('אלון', { municipalityId: cityB })).resolves.toBeTruthy();
  });

  it('refuses an unknown status and a name over 80 characters', async () => {
    await expect(seedSchool('א', { status: 'deleted' as 'active' })).rejects.toThrow();
    await expect(seedSchool('א'.repeat(81))).rejects.toThrow();
    expect(await schools()).toEqual([]);
  });

  it("refuses a committee for another municipality's school, or for a school that does not exist", async () => {
    const foreign = await seedSchool('של עיר ב', { municipalityId: cityB });
    await expect(seedCommittee(foreign, cityA, currentA)).rejects.toThrow();
    await expect(seedCommittee(UNKNOWN)).rejects.toThrow();
  });

  it('allows one committee per school and year', async () => {
    const id = await seedSchool('אלון');
    await seedCommittee(id);
    await expect(
      db.insert(committee).values({ municipalityId: cityA, academicYearId: currentA, schoolId: id, scope: 'school', name: 'שני' }),
    ).rejects.toThrow();
    await expect(seedCommittee(id, cityA, pastA)).resolves.toBeTruthy();
  });
});

describe('addSchool', () => {
  it('stores the cleaned name with its key, active, and audits it', async () => {
    const id = idFrom(await addSchool(db, cityA, '  ‏ממ״ד בדיקה​\u0000 '));
    expect(await schoolRow(id)).toMatchObject({
      municipalityId: cityA,
      name: 'ממ״ד בדיקה',
      nameKey: nameKey('ממ״ד בדיקה'),
      status: 'active',
    });
    const entry = await expectOneAudit('school.add', 'school', id);
    expect(entry.before).toBeNull();
    expect(entry.after).toMatchObject({ name: 'ממ״ד בדיקה' });
  });

  it.each([
    ['‏​', 'required'],
    ['א'.repeat(81), 'too_long'],
  ])('writes nothing for the name %j', async (name, code) => {
    const before = await snapshot();
    expect(await addSchool(db, cityA, name)).toEqual({ ok: false, reason: 'invalid', errors: { name: code } });
    expect(await snapshot()).toEqual(before);
  });

  it.each(['ממ"ד בדיקה', '  ממ״ד   בדיקה ', 'ממ‏״ד בדיקה', 'ממ”ד בדיקה'])(
    'refuses %j as the same name after normalization',
    async (name) => {
      idFrom(await addSchool(db, cityA, 'ממ״ד בדיקה'));
      const before = await snapshot();
      expect(await addSchool(db, cityA, name)).toEqual(DUPLICATE);
      expect(await snapshot()).toEqual(before);
    },
  );

  it("counts an archived school's name, and not another municipality's", async () => {
    await seedSchool('אלון', { status: 'archived' });
    expect(await addSchool(db, cityA, 'אלון')).toEqual(DUPLICATE);
    const id = idFrom(await addSchool(db, cityB, 'אלון'));
    expect((await schoolRow(id)).municipalityId).toBe(cityB);
    expect(await audits()).toMatchObject([{ municipalityId: cityB, targetId: id }]);
  });

  it('creates one school when the same name is sent many times at once', async () => {
    const results = await Promise.all(Array.from({ length: 6 }, () => addSchool(db, cityA, 'אלון')));
    expect(changedCount(results)).toBe(1);
    expect(results.filter((result) => !result.ok)).toEqual(Array.from({ length: 5 }, () => DUPLICATE));
    expect(await schools()).toHaveLength(1);
    expect(await audits()).toHaveLength(1);
  });
});

describe('renameSchool', () => {
  it('changes the name and key, and audits the old and new name', async () => {
    const id = await seedSchool('שם ישן');
    expect(await renameSchool(db, cityA, id, ' שם חדש‏ ')).toEqual({ ok: true, id, changed: true });
    expect(await schoolRow(id)).toMatchObject({ name: 'שם חדש', nameKey: nameKey('שם חדש') });
    const entry = await expectOneAudit('school.rename', 'school', id);
    expect(entry.before).toMatchObject({ name: 'שם ישן' });
    expect(entry.after).toMatchObject({ name: 'שם חדש' });
  });

  it('changes nothing when equal after cleaning', async () => {
    const id = await seedSchool('אלון');
    const before = await snapshot();
    expect(await renameSchool(db, cityA, id, '  ‏אלון ')).toEqual({ ok: true, id, changed: false });
    expect(await snapshot()).toEqual(before);
  });

  it('may rewrite its own name in a way that keeps the same key', async () => {
    const id = await seedSchool('ממ"ד');
    expect(await renameSchool(db, cityA, id, 'ממ״ד')).toEqual({ ok: true, id, changed: true });
    expect((await schoolRow(id)).name).toBe('ממ״ד');
  });

  it("refuses another school's name, and an invalid one", async () => {
    await seedSchool('ממ״ד', { status: 'archived' });
    const id = await seedSchool('אלון');
    const before = await snapshot();
    expect(await renameSchool(db, cityA, id, 'ממ"ד')).toEqual(DUPLICATE);
    expect(await renameSchool(db, cityA, id, '⠀')).toEqual({ ok: false, reason: 'invalid', errors: { name: 'required' } });
    expect(await snapshot()).toEqual(before);
  });

  it("answers not_found for another municipality's school and for malformed ids", async () => {
    const foreign = await seedSchool('של עיר ב', { municipalityId: cityB });
    const before = await snapshot();
    for (const id of [foreign, ...BAD_IDS]) expect(await renameSchool(db, cityA, id, 'שם אחר')).toEqual(NOT_FOUND);
    expect(await snapshot()).toEqual(before);
  });

  it('gives one of two schools renamed to the same name at once the name', async () => {
    const first = await seedSchool('ראשון');
    const second = await seedSchool('שני');
    const results = await Promise.all([renameSchool(db, cityA, first, 'משותף'), renameSchool(db, cityA, second, 'משותף')]);
    expect(changedCount(results)).toBe(1);
    expect(results.find((result) => !result.ok)).toEqual(DUPLICATE);
    expect((await schools()).filter((entry) => entry.name === 'משותף')).toHaveLength(1);
    expect(await audits()).toHaveLength(1);
  });
});

describe('setSchoolArchived', () => {
  it('archives and restores, keeps the chairperson, and audits each change once', async () => {
    const id = await seedSchool('אלון');
    const chair = await seedChair(id, 'יו״ר לבדיקה');
    const members = await memberships();

    expect(await setSchoolArchived(db, cityA, id, true)).toMatchObject({ ok: true, id, changed: true });
    expect((await schoolRow(id)).status).toBe('archived');
    expect(await memberships()).toEqual(members);
    expect(await listPublicSchools(db, cityA)).toEqual([]);
    const archived = await expectOneAudit('school.archive', 'school', id);
    expect(archived.before).not.toBeNull();
    expect(archived.after).not.toBeNull();

    expect(await setSchoolArchived(db, cityA, id, true)).toMatchObject({ ok: true, changed: false });
    expect(await audits()).toHaveLength(1);

    expect(await setSchoolArchived(db, cityA, id, false)).toMatchObject({ ok: true, id, changed: true });
    expect((await schoolRow(id)).status).toBe('active');
    expect((await getAdminSchool(db, cityA, id))?.chair?.id).toBe(chair);
    expect((await audits()).map((entry) => entry.action).sort()).toEqual(['school.archive', 'school.restore']);

    expect(await setSchoolArchived(db, cityA, id, false)).toMatchObject({ ok: true, changed: false });
    expect(await audits()).toHaveLength(2);
  });

  it("answers not_found for another municipality's school and for malformed ids", async () => {
    const foreign = await seedSchool('של עיר ב', { municipalityId: cityB });
    const before = await snapshot();
    for (const id of [foreign, ...BAD_IDS]) expect(await setSchoolArchived(db, cityA, id, true)).toEqual(NOT_FOUND);
    expect(await snapshot()).toEqual(before);
  });

  it('writes one change when sent many times at once', async () => {
    const id = await seedSchool('אלון');
    const results = await Promise.all(Array.from({ length: 6 }, () => setSchoolArchived(db, cityA, id, true)));
    expect(results.every((result) => result.ok)).toBe(true);
    expect(changedCount(results)).toBe(1);
    await expectOneAudit('school.archive', 'school', id);
  });
});

describe('listAdminSchools and getAdminSchool', () => {
  const member = (id: string, fullName: string, effectiveFrom: string | null, effectiveTo: string | null) => ({
    id,
    fullName,
    positionTitle: `תפקיד של ${fullName}`,
    effectiveFrom,
    effectiveTo,
  });

  it("separates archived schools and gives the current year's chair and former chairs, newest end first", async () => {
    const id = await seedSchool('אלון');
    const archived = await seedSchool('ברוש', { status: 'archived' });
    await seedSchool('של עיר ב', { municipalityId: cityB });
    const older = await seedChair(id, 'יצאה קודם', { status: 'former', effectiveTo: '2026-10-01' });
    const newer = await seedChair(id, 'יצא אחרון', { status: 'former', effectiveTo: '2026-11-01' });
    const chair = await seedChair(id, 'מכהנת', { effectiveFrom: '2026-11-01' });
    await seedChair(id, 'שנה קודמת', { yearId: pastA });
    await seedChair(id, 'שנה קודמת שסיים', { yearId: pastA, status: 'former' });

    const expected = {
      id,
      name: 'אלון',
      archived: false,
      chair: member(chair, 'מכהנת', '2026-11-01', null),
      formerChairs: [
        member(newer, 'יצא אחרון', null, '2026-11-01'),
        member(older, 'יצאה קודם', null, '2026-10-01'),
      ],
    };
    const archivedExpected = { id: archived, name: 'ברוש', archived: true, chair: null, formerChairs: [] };
    expect(await listAdminSchools(db, cityA)).toEqual({ hasCurrentYear: true, active: [expected], archived: [archivedExpected] });
    expect(await getAdminSchool(db, cityA, id)).toEqual(expected);
    expect(await getAdminSchool(db, cityA, archived)).toEqual(archivedExpected);
  });

  it('says there is no current year, and shows no chairs', async () => {
    const id = await seedSchool('אלון');
    await seedChair(id, 'מכהנת');
    await db.update(academicYear).set({ isCurrent: false }).where(eq(academicYear.id, currentA));
    expect(await listAdminSchools(db, cityA)).toEqual({
      hasCurrentYear: false,
      active: [{ id, name: 'אלון', archived: false, chair: null, formerChairs: [] }],
      archived: [],
    });
  });

  it("gives null for another municipality's school and for malformed ids", async () => {
    const foreign = await seedSchool('של עיר ב', { municipalityId: cityB });
    for (const id of [foreign, ...BAD_IDS]) expect(await getAdminSchool(db, cityA, id)).toBeNull();
  });
});

describe('addChair', () => {
  it("creates the school's committee for the current year, the person and the membership, and audits it", async () => {
    const schoolId = await seedSchool('אלון');
    const id = idFrom(await addChair(db, cityA, schoolId, { fullName: ' ‏דנה חדשה ', positionTitle: ' יו״ר\u0000 ' }));

    const created = await committeesOf(schoolId);
    expect(created).toMatchObject([{ municipalityId: cityA, academicYearId: currentA, scope: 'school' }]);
    expect(await row(id)).toMatchObject({
      committeeId: created[0]?.id,
      fullName: 'דנה חדשה',
      positionTitle: 'יו״ר',
      status: 'active',
      effectiveTo: null,
    });
    const [added] = await db.select().from(person).where(eq(person.id, (await row(id)).personId));
    expect(added?.municipalityId).toBe(cityA);

    const entry = await expectOneAudit('membership.add', 'membership', id);
    expect(entry.before).toBeNull();
    expect(entry.after).toMatchObject({ schoolId, fullName: 'דנה חדשה', positionTitle: 'יו״ר' });

    expect(await listPublicSchools(db, cityA)).toEqual([
      { id: schoolId, name: 'אלון', chair: { fullName: 'דנה חדשה', positionTitle: 'יו״ר' } },
    ]);
    // A school's chairperson is not a member of the citywide leadership.
    expect((await getCitywideLeadership(db, cityA))?.members).toEqual([]);
  });

  it('uses the existing committee after a term ended', async () => {
    const schoolId = await seedSchool('אלון');
    await seedChair(schoolId, 'קודמת', { status: 'former' });
    const id = idFrom(await addChair(db, cityA, schoolId, INPUT));
    expect(await committeesOf(schoolId)).toHaveLength(1);
    expect((await activeChairs(schoolId)).map((entry) => entry.id)).toEqual([id]);
  });

  it("leaves a past year's committee alone", async () => {
    const schoolId = await seedSchool('אלון');
    const past = await seedChair(schoolId, 'שנה קודמת', { yearId: pastA });
    const before = await row(past);
    idFrom(await addChair(db, cityA, schoolId, INPUT));
    expect(await row(past)).toEqual(before);
    expect(await committeesOf(schoolId)).toHaveLength(2);
  });

  it('answers occupied when there is an active chairperson, and writes nothing', async () => {
    const schoolId = await seedSchool('אלון');
    await seedChair(schoolId, 'מכהנת');
    const before = await snapshot();
    expect(await addChair(db, cityA, schoolId, INPUT)).toEqual(OCCUPIED);
    expect(await snapshot()).toEqual(before);
  });

  it('refuses an invalid input and writes nothing, not even a committee', async () => {
    const schoolId = await seedSchool('אלון');
    const before = await snapshot();
    expect(await addChair(db, cityA, schoolId, { fullName: '‏​', positionTitle: 'א'.repeat(81) })).toEqual({
      ok: false,
      reason: 'invalid',
      errors: { fullName: 'required', positionTitle: 'too_long' },
    });
    expect(await snapshot()).toEqual(before);
  });

  it('answers not_found for an archived school, another municipality, no current year and malformed ids', async () => {
    const archived = await seedSchool('בארכיון', { status: 'archived' });
    const foreign = await seedSchool('של עיר ב', { municipalityId: cityB });
    const open = await seedSchool('פתוח');
    const before = await snapshot();
    for (const id of [archived, foreign, ...BAD_IDS]) expect(await addChair(db, cityA, id, INPUT)).toEqual(NOT_FOUND);
    expect(await addChair(db, cityB, open, INPUT)).toEqual(NOT_FOUND);
    expect(await snapshot()).toEqual(before);

    await db.update(academicYear).set({ isCurrent: false }).where(eq(academicYear.id, currentA));
    const withoutYear = await snapshot();
    expect(await addChair(db, cityA, open, INPUT)).toEqual(NOT_FOUND);
    expect(await snapshot()).toEqual(withoutYear);
  });

  it('adds one chairperson and one committee when sent many times at once', async () => {
    const schoolId = await seedSchool('אלון');
    const results = await Promise.all(Array.from({ length: 6 }, () => addChair(db, cityA, schoolId, INPUT)));
    expect(changedCount(results)).toBe(1);
    expect(results.filter((result) => !result.ok)).toEqual(Array.from({ length: 5 }, () => OCCUPIED));
    expect(await committeesOf(schoolId)).toHaveLength(1);
    expect(await activeChairs(schoolId)).toHaveLength(1);
    expect(await db.$count(person)).toBe(1);
    expect(await audits()).toHaveLength(1);
  });
});

const CHAIR_WRITES: [string, (schoolId: string, chairId: string) => Promise<SchoolResult>][] = [
  ['updateChair', (schoolId, chairId) => updateChair(db, cityA, schoolId, chairId, INPUT)],
  ['replaceChair', (schoolId, chairId) => replaceChair(db, cityA, schoolId, chairId, NEXT, TODAY, TODAY)],
  ['endChair', (schoolId, chairId) => endChair(db, cityA, schoolId, chairId, TODAY, TODAY)],
];

describe.each(CHAIR_WRITES)('%s: only a membership of this school in the current year', (_name, write) => {
  /** `own` has a chairperson, so a wrong write has something to damage. */
  async function seedOwn() {
    const own = await seedSchool('שלנו');
    const chair = await seedChair(own, 'מכהנת');
    return { own, chair };
  }

  it.each(['active', 'former'] as const)('refuses %s memberships from anywhere else', async (status) => {
    const { own } = await seedOwn();
    const other = await seedSchool('אחר');
    const foreign = await seedSchool('של עיר ב', { municipalityId: cityB });
    const outsiders = [
      await seedChair(other, 'של בית ספר אחר', { status }),
      await seedChair(own, 'של שנה קודמת', { status, yearId: pastA }),
      await seedChair(null, 'של ההנהגה', { status, committeeId: citywideA }),
      await seedChair(foreign, 'של עיר ב', { status, municipalityId: cityB, yearId: currentB }),
    ];
    const before = await snapshot();
    for (const id of outsiders) expect(await write(own, id)).toEqual(NOT_FOUND);
    expect(await snapshot()).toEqual(before);
  });

  it('refuses malformed ids, of the chairperson and of the school', async () => {
    const { own, chair } = await seedOwn();
    const before = await snapshot();
    for (const id of BAD_IDS) {
      expect(await write(own, id)).toEqual(NOT_FOUND);
      expect(await write(id, chair)).toEqual(NOT_FOUND);
    }
    expect(await snapshot()).toEqual(before);
  });

  it("refuses another municipality's school with its own chairperson", async () => {
    const foreign = await seedSchool('של עיר ב', { municipalityId: cityB });
    const chair = await seedChair(foreign, 'של עיר ב', { municipalityId: cityB, yearId: currentB });
    const before = await snapshot();
    expect(await write(foreign, chair)).toEqual(NOT_FOUND);
    expect(await snapshot()).toEqual(before);
  });

  it('refuses an archived school', async () => {
    const { own, chair } = await seedOwn();
    await db.update(school).set({ status: 'archived' }).where(eq(school.id, own));
    const before = await snapshot();
    expect(await write(own, chair)).toEqual(NOT_FOUND);
    expect(await snapshot()).toEqual(before);
  });

  it('refuses when there is no current year', async () => {
    const { own, chair } = await seedOwn();
    await db.update(academicYear).set({ isCurrent: false }).where(eq(academicYear.id, currentA));
    const before = await snapshot();
    expect(await write(own, chair)).toEqual(NOT_FOUND);
    expect(await snapshot()).toEqual(before);
  });
});

describe('updateChair', () => {
  it('corrects the name and position only, and audits the old and new values', async () => {
    const schoolId = await seedSchool('אלון');
    const id = await seedChair(schoolId, 'שם ישן', { effectiveFrom: YEAR_START });
    const before = await row(id);
    expect(await updateChair(db, cityA, schoolId, id, { fullName: ' שם מתוקן ', positionTitle: 'תפקיד מתוקן‏' })).toEqual({
      ok: true,
      id,
      changed: true,
    });
    expect(await row(id)).toEqual({ ...before, fullName: 'שם מתוקן', positionTitle: 'תפקיד מתוקן' });
    const entry = await expectOneAudit('membership.update', 'membership', id);
    expect(entry.before).toMatchObject({ fullName: 'שם ישן' });
    expect(entry.after).toMatchObject({ schoolId, fullName: 'שם מתוקן', positionTitle: 'תפקיד מתוקן' });
  });

  it('changes nothing when equal after cleaning, and refuses an invalid input', async () => {
    const schoolId = await seedSchool('אלון');
    const id = await seedChair(schoolId, 'שם קיים');
    const before = await snapshot();
    expect(
      await updateChair(db, cityA, schoolId, id, { fullName: '  שם ​קיים ', positionTitle: '‏תפקיד של שם קיים' }),
    ).toEqual({ ok: true, id, changed: false });
    expect(await updateChair(db, cityA, schoolId, id, { fullName: '⠀', positionTitle: 'תפקיד' })).toEqual({
      ok: false,
      reason: 'invalid',
      errors: { fullName: 'required' },
    });
    expect(await snapshot()).toEqual(before);
  });

  it('refuses a former chairperson', async () => {
    const schoolId = await seedSchool('אלון');
    const id = await seedChair(schoolId, 'לשעבר', { status: 'former' });
    const before = await snapshot();
    expect(await updateChair(db, cityA, schoolId, id, INPUT)).toEqual(NOT_FOUND);
    expect(await snapshot()).toEqual(before);
  });

  it.each(['a past year', 'the citywide leadership'])('does not rename a person also shown in %s', async (where) => {
    const schoolId = await seedSchool('אלון');
    const id = await seedChair(schoolId, 'שם משותף');
    const shared = (await row(id)).personId;
    const elsewhere =
      where === 'a past year'
        ? await seedChair(schoolId, 'x', { yearId: pastA, personId: shared })
        : await seedChair(null, 'x', { committeeId: citywideA, personId: shared });
    const other = await row(elsewhere);

    expect(await updateChair(db, cityA, schoolId, id, INPUT)).toEqual({ ok: true, id, changed: true });
    expect(await row(elsewhere)).toEqual(other);
    expect(await row(id)).toMatchObject(INPUT);
    expect((await row(id)).personId).not.toBe(shared);
  });

  it('writes one audit row for the same change sent many times at once', async () => {
    const schoolId = await seedSchool('אלון');
    const id = await seedChair(schoolId, 'שם ישן');
    const results = await Promise.all(Array.from({ length: 6 }, () => updateChair(db, cityA, schoolId, id, INPUT)));
    expect(results.every((result) => result.ok)).toBe(true);
    expect(changedCount(results)).toBe(1);
    await expectOneAudit('membership.update', 'membership', id);
  });
});

describe('replaceChair', () => {
  it('ends the old term on the date, starts the new one then, and audits both', async () => {
    const schoolId = await seedSchool('אלון');
    const old = await seedChair(schoolId, 'יוצאת');
    const before = await row(old);

    const id = idFrom(await replaceChair(db, cityA, schoolId, old, NEXT, '2026-11-15', TODAY));

    expect(id).not.toBe(old);
    expect(await row(old)).toEqual({ ...before, status: 'former', effectiveTo: '2026-11-15' });
    expect(await row(id)).toMatchObject({
      ...NEXT,
      committeeId: before.committeeId,
      status: 'active',
      effectiveFrom: '2026-11-15',
      effectiveTo: null,
    });
    expect((await row(id)).personId).not.toBe(before.personId);

    const rows = await audits();
    expect(rows).toHaveLength(2);
    const end = rows.find((entry) => entry.action === 'membership.end');
    const add = rows.find((entry) => entry.action === 'membership.add');
    expect(end).toMatchObject({ municipalityId: cityA, actor: 'admin', targetType: 'membership', targetId: old });
    expect(end?.after).toMatchObject({ schoolId, effectiveTo: '2026-11-15' });
    expect(add).toMatchObject({ municipalityId: cityA, actor: 'admin', targetType: 'membership', targetId: id });
    expect(add?.before).toBeNull();
    expect(add?.after).toMatchObject({ schoolId, ...NEXT });

    expect((await getAdminSchool(db, cityA, schoolId))?.formerChairs.map((entry) => entry.id)).toEqual([old]);
  });

  it('creates nothing on a second submit', async () => {
    const schoolId = await seedSchool('אלון');
    const old = await seedChair(schoolId, 'יוצאת');
    idFrom(await replaceChair(db, cityA, schoolId, old, NEXT, TODAY, TODAY));
    const before = await snapshot();
    expect(await replaceChair(db, cityA, schoolId, old, NEXT, TODAY, TODAY)).toMatchObject({ ok: true, changed: false });
    expect(await snapshot()).toEqual(before);
  });

  it('replaces once when sent many times at once', async () => {
    const schoolId = await seedSchool('אלון');
    const old = await seedChair(schoolId, 'יוצאת');
    const results = await Promise.all(
      Array.from({ length: 6 }, () => replaceChair(db, cityA, schoolId, old, NEXT, TODAY, TODAY)),
    );
    expect(results.every((result) => result.ok)).toBe(true);
    expect(changedCount(results)).toBe(1);
    expect(await memberships()).toHaveLength(2);
    expect(await activeChairs(schoolId)).toHaveLength(1);
    expect(await db.$count(person)).toBe(2);
    expect(await audits()).toHaveLength(2);
  });

  it('writes nothing for an invalid new chairperson: the old term goes on', async () => {
    const schoolId = await seedSchool('אלון');
    const old = await seedChair(schoolId, 'מכהנת');
    const before = await snapshot();
    expect(await replaceChair(db, cityA, schoolId, old, { fullName: '', positionTitle: 'תפקיד' }, TODAY, TODAY)).toEqual({
      ok: false,
      reason: 'invalid',
      errors: { fullName: 'required' },
    });
    expect(await snapshot()).toEqual(before);
  });
});

type Dated = (schoolId: string, chairId: string, date: string, today: string) => Promise<SchoolResult>;
const DATED: [string, Dated][] = [
  ['replaceChair', (schoolId, chairId, date, today) => replaceChair(db, cityA, schoolId, chairId, NEXT, date, today)],
  ['endChair', (schoolId, chairId, date, today) => endChair(db, cityA, schoolId, chairId, date, today)],
];

describe.each(DATED)('%s: the date', (_name, write) => {
  async function seedStarting(effectiveFrom: string | null) {
    const schoolId = await seedSchool('אלון');
    return { schoolId, chair: await seedChair(schoolId, 'מכהנת', { effectiveFrom }) };
  }

  it.each([
    ['', 'required', null],
    ['03.12.2026', 'invalid_date', null],
    ['2026-02-30', 'invalid_date', null],
    ['0000-01-01', 'invalid_date', null],
    ['2026-12-04', 'future_date', null],
    ['2026-10-14', 'before_start', '2026-10-15'],
    // An unknown start: the floor is the first day of the year.
    ['2026-08-31', 'before_start', null],
  ] as const)('refuses %j (%s) and writes nothing', async (date, code, effectiveFrom) => {
    const { schoolId, chair } = await seedStarting(effectiveFrom);
    const before = await snapshot();
    expect(await write(schoolId, chair, date, TODAY)).toEqual({ ok: false, reason: 'invalid', errors: { date: code } });
    expect(await snapshot()).toEqual(before);
  });

  it.each([
    ['2026-10-15', '2026-10-15'],
    [TODAY, '2026-10-15'],
    [YEAR_START, null],
    // A known start before the year is the floor itself.
    ['2026-08-20', '2026-08-15'],
  ] as const)('accepts %s when the term started %j', async (date, effectiveFrom) => {
    const { schoolId, chair } = await seedStarting(effectiveFrom);
    expect(await write(schoolId, chair, date, TODAY)).toMatchObject({ ok: true, changed: true });
    expect(await row(chair)).toMatchObject({ status: 'former', effectiveTo: date });
  });

  /** A chairperson with an unknown start, after former ones of the same school and year. */
  async function seedAfter(...ends: string[]) {
    const seeded = await seedStarting(null);
    for (const effectiveTo of ends) {
      await seedChair(seeded.schoolId, `קודם ${effectiveTo}`, { status: 'former', effectiveTo });
    }
    return seeded;
  }

  it('with an unknown start, does not overlap the latest term that ended', async () => {
    const { schoolId, chair } = await seedAfter('2026-11-01', '2026-10-01');
    const before = await snapshot();
    expect(await write(schoolId, chair, '2026-10-31', TODAY)).toEqual({
      ok: false,
      reason: 'invalid',
      errors: { date: 'before_start' },
    });
    expect(await snapshot()).toEqual(before);
    expect(await write(schoolId, chair, '2026-11-01', TODAY)).toMatchObject({ ok: true, changed: true });
    expect(await row(chair)).toMatchObject({ status: 'former', effectiveTo: '2026-11-01' });
  });

  it('with an unknown start, keeps the year start when it is later than the last end', async () => {
    const { schoolId, chair } = await seedAfter('2026-08-15');
    expect(await write(schoolId, chair, '2026-08-31', TODAY)).toEqual({
      ok: false,
      reason: 'invalid',
      errors: { date: 'before_start' },
    });
    expect(await write(schoolId, chair, YEAR_START, TODAY)).toMatchObject({ ok: true, changed: true });
  });

  it('with an unknown start before the year begins, the last end is the floor', async () => {
    const { schoolId, chair } = await seedAfter('2026-08-10');
    expect(await write(schoolId, chair, '2026-08-09', '2026-08-15')).toEqual({
      ok: false,
      reason: 'invalid',
      errors: { date: 'before_start' },
    });
    expect(await write(schoolId, chair, '2026-08-10', '2026-08-15')).toMatchObject({ ok: true, changed: true });
  });

  it("takes no floor from another school's or a past year's former chairperson", async () => {
    const { schoolId, chair } = await seedStarting(null);
    const other = await seedSchool('אחר');
    await seedChair(other, 'של בית ספר אחר', { status: 'former', effectiveTo: '2026-11-01' });
    await seedChair(schoolId, 'של שנה קודמת', { status: 'former', effectiveTo: '2026-11-01', yearId: pastA });
    expect(await write(schoolId, chair, YEAR_START, TODAY)).toMatchObject({ ok: true, changed: true });
  });

  it('has no floor for an unknown start while the year has not begun', async () => {
    const { schoolId, chair } = await seedStarting(null);
    expect(await write(schoolId, chair, '2026-08-01', '2026-08-15')).toMatchObject({ ok: true, changed: true });
  });
});

describe('endChair', () => {
  it('ends the term, keeps the membership, and audits it', async () => {
    const schoolId = await seedSchool('אלון');
    const chair = await seedChair(schoolId, 'יוצאת');
    const before = await row(chair);

    expect(await endChair(db, cityA, schoolId, chair, '2026-11-15', TODAY)).toMatchObject({ ok: true, changed: true });

    expect(await row(chair)).toEqual({ ...before, status: 'former', effectiveTo: '2026-11-15' });
    const entry = await expectOneAudit('membership.end', 'membership', chair);
    expect(entry.before).toMatchObject({ status: 'active' });
    expect(entry.after).toMatchObject({ schoolId, status: 'former', effectiveTo: '2026-11-15' });
    expect(await listPublicSchools(db, cityA)).toEqual([{ id: schoolId, name: 'אלון', chair: null }]);
  });

  it('changes nothing for a term that already ended', async () => {
    const schoolId = await seedSchool('אלון');
    const chair = await seedChair(schoolId, 'לשעבר', { status: 'former', effectiveTo: '2026-10-01' });
    const before = await snapshot();
    expect(await endChair(db, cityA, schoolId, chair, TODAY, TODAY)).toMatchObject({ ok: true, changed: false });
    expect(await snapshot()).toEqual(before);
  });

  it('writes one change when sent many times at once', async () => {
    const schoolId = await seedSchool('אלון');
    const chair = await seedChair(schoolId, 'יוצאת');
    const results = await Promise.all(Array.from({ length: 6 }, () => endChair(db, cityA, schoolId, chair, TODAY, TODAY)));
    expect(results.every((result) => result.ok)).toBe(true);
    expect(changedCount(results)).toBe(1);
    await expectOneAudit('membership.end', 'membership', chair);
  });
});

describe('the change and its audit row are one transaction', () => {
  afterAll(dropAuditBlocker);

  type Seeded = { open: string; chaired: string; chair: string; archived: string };

  const WRITES: [string, (ids: Seeded) => Promise<unknown>][] = [
    ['addSchool', () => addSchool(db, cityA, 'חדש')],
    ['renameSchool', ({ open }) => renameSchool(db, cityA, open, 'שם אחר')],
    ['archive', ({ open }) => setSchoolArchived(db, cityA, open, true)],
    ['restore', ({ archived }) => setSchoolArchived(db, cityA, archived, false)],
    // No committee yet: it must not stay behind either.
    ['addChair', ({ open }) => addChair(db, cityA, open, INPUT)],
    ['updateChair', ({ chaired, chair }) => updateChair(db, cityA, chaired, chair, INPUT)],
    ['replaceChair', ({ chaired, chair }) => replaceChair(db, cityA, chaired, chair, NEXT, TODAY, TODAY)],
    ['endChair', ({ chaired, chair }) => endChair(db, cityA, chaired, chair, TODAY, TODAY)],
  ];

  async function seedAll(): Promise<Seeded> {
    const open = await seedSchool('פתוח');
    const chaired = await seedSchool('עם יו״ר');
    const archived = await seedSchool('בארכיון', { status: 'archived' });
    return { open, chaired, archived, chair: await seedChair(chaired, 'מכהנת') };
  }

  async function expectRollback(ids: Seeded, write: (ids: Seeded) => Promise<unknown>, action?: 'membership.add' | 'membership.end') {
    const before = await snapshot();
    await blockAudit(action);
    try {
      await expect(write(ids)).rejects.toThrow();
    } finally {
      await dropAuditBlocker();
    }
    expect(await snapshot()).toEqual(before);
  }

  it.each(WRITES)('%s writes nothing when the audit row cannot be written', async (_name, write) => {
    await expectRollback(await seedAll(), write);
  });

  it.each(['membership.add', 'membership.end'] as const)(
    'a replacement is wholly undone when only the %s row fails',
    async (action) => {
      await expectRollback(await seedAll(), ({ chaired, chair }) => replaceChair(db, cityA, chaired, chair, NEXT, TODAY, TODAY), action);
    },
  );
});
