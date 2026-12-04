import { asc, eq, sql } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { academicYear, auditLog, committee, membership, municipality, person } from '@/db/schema';
import type { MemberResult } from '@/server/contracts';
import { getCitywideLeadership } from '@/server/leadership';
import { getTestDb, resetDb } from '@/test/db';
import { addMember, endMember, getAdminLeadership, moveMember, restoreMember, updateMember } from './service';

const db = getTestDb();

const cityA = '30000000-0000-4000-8000-000000000001';
const cityB = '30000000-0000-4000-8000-000000000002';
const currentA = '30000000-0000-4000-8000-000000000011';
const pastA = '30000000-0000-4000-8000-000000000012';
const currentB = '30000000-0000-4000-8000-000000000013';
const citywideA = '30000000-0000-4000-8000-000000000021';
const pastCitywideA = '30000000-0000-4000-8000-000000000022';
const schoolA = '30000000-0000-4000-8000-000000000023';
const citywideB = '30000000-0000-4000-8000-000000000024';

const TODAY = '2026-12-03';
const INPUT = { fullName: 'שם חדש לבדיקה', positionTitle: 'תפקיד חדש' };
const NOT_FOUND: MemberResult = { ok: false, reason: 'not_found' };
const FIVE = ['ראשון', 'שנייה', 'שלישי', 'רביעית', 'חמישי'];

type SeedOptions = {
  committeeId?: string;
  municipalityId?: string;
  status?: 'active' | 'former';
  effectiveFrom?: string | null;
  effectiveTo?: string | null;
  id?: string;
};

async function seedCities(): Promise<void> {
  await db.insert(municipality).values([
    { id: cityA, slug: 'admin-leadership-a', name: 'עיר א' },
    { id: cityB, slug: 'admin-leadership-b', name: 'עיר ב' },
  ]);
  const dates = { startsOn: '2026-09-01', endsOn: '2027-08-31' };
  await db.insert(academicYear).values([
    { id: currentA, municipalityId: cityA, label: 'שנה נוכחית', ...dates, isCurrent: true },
    { id: pastA, municipalityId: cityA, label: 'שנה קודמת', startsOn: '2025-09-01', endsOn: '2026-08-31' },
    { id: currentB, municipalityId: cityB, label: 'שנה נוכחית', ...dates, isCurrent: true },
  ]);
  await db.insert(committee).values([
    { id: citywideA, municipalityId: cityA, academicYearId: currentA, scope: 'citywide', name: 'הנהגה לבדיקה' },
    { id: pastCitywideA, municipalityId: cityA, academicYearId: pastA, scope: 'citywide', name: 'הנהגה קודמת' },
    { id: schoolA, municipalityId: cityA, academicYearId: currentA, scope: 'school', name: 'ועד בית ספר' },
    { id: citywideB, municipalityId: cityB, academicYearId: currentB, scope: 'citywide', name: 'הנהגה של עיר ב' },
  ]);
}

/** A membership written directly, with its own person. */
async function seedMember(fullName: string, sortOrder: number, options: SeedOptions = {}): Promise<string> {
  const [created] = await db
    .insert(person)
    .values({ municipalityId: options.municipalityId ?? cityA, fullName })
    .returning({ id: person.id });
  if (!created) throw new Error('person insert returned no row');
  const [row] = await db
    .insert(membership)
    .values({
      ...(options.id ? { id: options.id } : {}),
      committeeId: options.committeeId ?? citywideA,
      personId: created.id,
      positionTitle: `תפקיד של ${fullName}`,
      sortOrder,
      status: options.status ?? 'active',
      effectiveFrom: options.effectiveFrom ?? null,
      effectiveTo: options.effectiveTo ?? null,
    })
    .returning({ id: membership.id });
  if (!row) throw new Error('membership insert returned no row');
  return row.id;
}

async function seedThree(): Promise<[string, string, string]> {
  return [await seedMember('ראשון', 1), await seedMember('שנייה', 2), await seedMember('שלישי', 3)];
}

async function seedFive(): Promise<string[]> {
  const ids: string[] = [];
  for (const [index, name] of FIVE.entries()) ids.push(await seedMember(name, index + 1));
  return ids;
}

/** Every membership with its person's name, in a stable order: equal snapshots mean nothing changed. */
function snapshot() {
  return db
    .select({
      id: membership.id,
      committeeId: membership.committeeId,
      personId: membership.personId,
      fullName: person.fullName,
      positionTitle: membership.positionTitle,
      sortOrder: membership.sortOrder,
      status: membership.status,
      effectiveFrom: membership.effectiveFrom,
      effectiveTo: membership.effectiveTo,
    })
    .from(membership)
    .innerJoin(person, eq(person.id, membership.personId))
    .orderBy(asc(membership.id));
}

async function row(id: string) {
  const found = (await snapshot()).find((entry) => entry.id === id);
  if (!found) throw new Error(`No membership ${id}`);
  return found;
}

const audits = () => db.select().from(auditLog).orderBy(asc(auditLog.createdAt));
const peopleCount = () => db.$count(person);

/** The active members of city A's current citywide committee, in order: ids and their numbers. */
async function activeOrder(): Promise<{ id: string; sortOrder: number }[]> {
  return (await snapshot())
    .filter((entry) => entry.committeeId === citywideA && entry.status === 'active')
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id))
    .map(({ id, sortOrder }) => ({ id, sortOrder }));
}

const numbered = (...ids: string[]) => ids.map((id, index) => ({ id, sortOrder: index + 1 }));

function idFrom(result: MemberResult): string {
  expect(result).toMatchObject({ ok: true, changed: true });
  if (!result.ok) throw new Error('Expected a successful save');
  return result.id;
}

const changedCount = (results: MemberResult[]) => results.filter((result) => result.ok && result.changed).length;

async function expectOneAudit(action: string, targetId: string) {
  const rows = await audits();
  expect(rows).toHaveLength(1);
  const [entry] = rows;
  expect(entry).toMatchObject({ municipalityId: cityA, actor: 'admin', action, targetType: 'membership', targetId });
  expect(entry?.createdAt).toBeInstanceOf(Date);
  if (!entry) throw new Error('No audit row');
  return entry;
}

async function dropAuditBlocker(): Promise<void> {
  await db.execute(sql`DROP TRIGGER IF EXISTS test_block_audit ON audit_log`);
  await db.execute(sql`DROP FUNCTION IF EXISTS test_block_audit()`);
}

beforeEach(async () => {
  await resetDb(db);
  await seedCities();
});

describe('the audit table', () => {
  it('is indexed by municipality, target type and target id', async () => {
    const indexes = await db.execute(sql`SELECT indexdef FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'audit_log'`);
    const definitions = Array.from(indexes, (entry) => String(entry.indexdef));
    expect(definitions.some((def) => /\(municipality_id, target_type, target_id\)/.test(def))).toBe(true);
  });
});

describe('getAdminLeadership', () => {
  it('lists active members by sort_order then id, and former ones newest end first', async () => {
    const low = '30000000-0000-4000-8000-0000000000a1';
    const high = '30000000-0000-4000-8000-0000000000a2';
    await seedMember('תיקו ב', 2, { id: high });
    await seedMember('תיקו א', 2, { id: low });
    const first = await seedMember('ראשון', 1, { effectiveFrom: '2026-09-01' });
    const older = await seedMember('יצא קודם', 1, { status: 'former', effectiveTo: '2026-10-01' });
    const newer = await seedMember('יצאה אחרונה', 2, { status: 'former', effectiveTo: '2026-11-01' });
    await seedMember('שנה קודמת', 1, { committeeId: pastCitywideA });
    await seedMember('בית ספר', 1, { committeeId: schoolA });
    await seedMember('עיר אחרת', 1, { committeeId: citywideB, municipalityId: cityB });
    await seedMember('אדם מעיר אחרת', 3, { municipalityId: cityB });

    const member = (id: string, fullName: string, effectiveFrom: string | null, effectiveTo: string | null) => ({
      id,
      fullName,
      positionTitle: `תפקיד של ${fullName}`,
      effectiveFrom,
      effectiveTo,
    });
    expect(await getAdminLeadership(db, cityA)).toEqual({
      committeeName: 'הנהגה לבדיקה',
      academicYearLabel: 'שנה נוכחית',
      active: [
        member(first, 'ראשון', '2026-09-01', null),
        member(low, 'תיקו א', null, null),
        member(high, 'תיקו ב', null, null),
      ],
      former: [
        member(newer, 'יצאה אחרונה', null, '2026-11-01'),
        member(older, 'יצא קודם', null, '2026-10-01'),
      ],
    });
  });

  it('gives empty lists for a committee with no members', async () => {
    expect(await getAdminLeadership(db, cityA)).toMatchObject({ active: [], former: [] });
  });

  it('gives null without a current citywide committee, and addMember then writes nothing', async () => {
    await db.update(academicYear).set({ isCurrent: false }).where(eq(academicYear.id, currentA));
    expect(await getAdminLeadership(db, cityA)).toBeNull();
    expect(await addMember(db, cityA, INPUT)).toEqual(NOT_FOUND);
    expect(await snapshot()).toEqual([]);
    expect(await peopleCount()).toBe(0);
    expect(await audits()).toEqual([]);
  });
});

describe('tenancy: a membership outside the current citywide committee is not_found', () => {
  const writes: [string, (id: string) => Promise<MemberResult>][] = [
    ['updateMember', (id) => updateMember(db, cityA, id, INPUT)],
    ['moveMember up', (id) => moveMember(db, cityA, id, 'up')],
    ['moveMember down', (id) => moveMember(db, cityA, id, 'down')],
    ['moveMember up many', (id) => moveMember(db, cityA, id, 'up', 100)],
    ['moveMember down many', (id) => moveMember(db, cityA, id, 'down', 100)],
    ['endMember', (id) => endMember(db, cityA, id, TODAY, TODAY)],
    ['restoreMember', (id) => restoreMember(db, cityA, id)],
  ];

  const outsiders: [string, SeedOptions][] = [
    ['another municipality', { committeeId: citywideB, municipalityId: cityB }],
    ['a past year', { committeeId: pastCitywideA }],
    ['a school committee', { committeeId: schoolA }],
  ];

  describe.each(writes)('%s', (_name, write) => {
    it.each(outsiders)('refuses a member of %s, active or former', async (_where, options) => {
      await seedThree();
      const targets: string[] = [];
      for (const status of ['active', 'former'] as const) {
        const effectiveTo = status === 'former' ? '2026-10-01' : null;
        // Two of each, so that a wrongly accepted move would have somewhere to go.
        targets.push(await seedMember(`זר ${status} א`, 1, { ...options, status, effectiveTo }));
        targets.push(await seedMember(`זר ${status} ב`, 2, { ...options, status, effectiveTo }));
      }
      const before = await snapshot();
      for (const id of targets) expect(await write(id)).toEqual(NOT_FOUND);
      expect(await snapshot()).toEqual(before);
      expect(await audits()).toEqual([]);
    });

    it.each([
      '',
      'not-a-uuid',
      '1',
      "' OR '1'='1",
      '30000000-0000-4000-8000-0000000000ff',
      '30000000-0000-4000-8000-0000000000ff-extra',
      'abc\u0000',
    ])('answers not_found to the id %j', async (id) => {
      await seedThree();
      const before = await snapshot();
      expect(await write(id)).toEqual(NOT_FOUND);
      expect(await snapshot()).toEqual(before);
      expect(await audits()).toEqual([]);
    });
  });

  it("does not let one municipality reach another's current member by passing its own id", async () => {
    const [first] = await seedThree();
    const before = await snapshot();
    expect(await updateMember(db, cityB, first, INPUT)).toEqual(NOT_FOUND);
    expect(await endMember(db, cityB, first, TODAY, TODAY)).toEqual(NOT_FOUND);
    expect(await snapshot()).toEqual(before);
    expect(await audits()).toEqual([]);
  });

  it("never renames a person of another municipality, even one listed in this committee", async () => {
    const stranger = await seedMember('אדם מעיר אחרת', 1, { municipalityId: cityB });
    const before = await snapshot();
    expect(await updateMember(db, cityA, stranger, INPUT)).toEqual(NOT_FOUND);
    expect(await snapshot()).toEqual(before);
    expect(await audits()).toEqual([]);
  });
});

describe('addMember', () => {
  it('adds a new person last in order, active, with unknown dates, and audits it', async () => {
    await seedMember('ראשון', 4);
    await seedMember('שנייה', 7);

    const id = idFrom(await addMember(db, cityA, { fullName: '  ‏דנה חדשה ', positionTitle: ' מזכירה\u0000 ' }));

    expect(await row(id)).toMatchObject({
      committeeId: citywideA,
      fullName: 'דנה חדשה',
      positionTitle: 'מזכירה',
      status: 'active',
      effectiveFrom: null,
      effectiveTo: null,
    });
    expect((await activeOrder()).at(-1)?.id).toBe(id);
    expect((await row(id)).sortOrder).toBeGreaterThan(7);
    const [added] = await db
      .select({ municipalityId: person.municipalityId })
      .from(person)
      .where(eq(person.id, (await row(id)).personId));
    expect(added?.municipalityId).toBe(cityA);
    expect((await getCitywideLeadership(db, cityA))?.members.at(-1)).toEqual({
      id,
      fullName: 'דנה חדשה',
      positionTitle: 'מזכירה',
    });

    const entry = await expectOneAudit('membership.add', id);
    expect(entry.before).toBeNull();
    const { personId, sortOrder } = await row(id);
    expect(entry.after).toMatchObject({ personId, sortOrder });
    expect(JSON.stringify(entry.after)).toContain('דנה חדשה');
    expect(JSON.stringify(entry.after)).toContain('מזכירה');
  });

  it('adds only to the municipality it is given', async () => {
    const id = idFrom(await addMember(db, cityB, INPUT));
    expect((await row(id)).committeeId).toBe(citywideB);
    expect(await audits()).toMatchObject([{ municipalityId: cityB, targetId: id }]);
  });

  it('writes nothing for an invalid input', async () => {
    expect(await addMember(db, cityA, { fullName: '‏​', positionTitle: 'א'.repeat(81) })).toEqual({
      ok: false,
      reason: 'invalid',
      errors: { fullName: 'required', positionTitle: 'too_long' },
    });
    expect(await snapshot()).toEqual([]);
    expect(await peopleCount()).toBe(0);
    expect(await audits()).toEqual([]);
  });

  it('keeps distinct places in the order when many are added at once', async () => {
    await seedThree();
    const results = await Promise.all(
      Array.from({ length: 8 }, (_, i) => addMember(db, cityA, { fullName: `חדש ${i}`, positionTitle: 'תפקיד' })),
    );
    const ids = results.map(idFrom);
    expect(new Set(ids).size).toBe(8);
    const order = await activeOrder();
    expect(order).toHaveLength(11);
    expect(new Set(order.map((entry) => entry.sortOrder)).size).toBe(11);
    expect((await audits()).map((entry) => entry.targetId).sort()).toEqual([...ids].sort());
  });
});

describe('updateMember', () => {
  it('changes the name and position only, and audits the old and new values', async () => {
    const id = await seedMember('שם ישן', 2, { effectiveFrom: '2026-09-01' });
    const before = await row(id);

    expect(await updateMember(db, cityA, id, { fullName: ' שם מתוקן ', positionTitle: 'תפקיד מתוקן‏' })).toEqual({
      ok: true,
      id,
      changed: true,
    });

    expect(await row(id)).toEqual({ ...before, fullName: 'שם מתוקן', positionTitle: 'תפקיד מתוקן' });
    const entry = await expectOneAudit('membership.update', id);
    expect(JSON.stringify(entry.before)).toContain('שם ישן');
    expect(JSON.stringify(entry.after)).toContain('שם מתוקן');
    expect(JSON.stringify(entry.after)).toContain('תפקיד מתוקן');
  });

  it('changes nothing and writes no audit when equal after cleaning', async () => {
    const id = await seedMember('שם קיים', 1);
    const before = await snapshot();
    expect(
      await updateMember(db, cityA, id, { fullName: '  שם ​קיים ', positionTitle: '‏תפקיד של שם קיים' }),
    ).toEqual({ ok: true, id, changed: false });
    expect(await snapshot()).toEqual(before);
    expect(await audits()).toEqual([]);
  });

  it('refuses an invalid input and writes nothing', async () => {
    const id = await seedMember('שם קיים', 1);
    const before = await snapshot();
    expect(await updateMember(db, cityA, id, { fullName: '⠀', positionTitle: 'תפקיד' })).toEqual({
      ok: false,
      reason: 'invalid',
      errors: { fullName: 'required' },
    });
    expect(await snapshot()).toEqual(before);
    expect(await audits()).toEqual([]);
  });

  it('refuses a former member', async () => {
    const id = await seedMember('לשעבר', 1, { status: 'former', effectiveTo: '2026-10-01' });
    const before = await snapshot();
    expect(await updateMember(db, cityA, id, INPUT)).toEqual(NOT_FOUND);
    expect(await snapshot()).toEqual(before);
    expect(await audits()).toEqual([]);
  });

  it('writes one audit row for the same change sent many times at once', async () => {
    const id = await seedMember('שם ישן', 1);
    const results = await Promise.all(Array.from({ length: 6 }, () => updateMember(db, cityA, id, INPUT)));
    expect(results.every((result) => result.ok)).toBe(true);
    expect(changedCount(results)).toBe(1);
    await expectOneAudit('membership.update', id);
  });
});

describe('moveMember', () => {
  it.each([
    ['up', 1, [1, 0, 2], 0],
    ['down', 1, [0, 2, 1], 2],
  ] as const)('moves %s, numbers the members 1..n and audits it', async (direction, from, expected, other) => {
    const ids = await seedThree();
    const id = ids[from];
    expect(await moveMember(db, cityA, id, direction)).toEqual({ ok: true, id, changed: true });
    expect(await activeOrder()).toEqual(numbered(...expected.map((index) => ids[index])));
    const entry = await expectOneAudit('membership.move', id);
    expect(entry.before).toEqual({ position: from + 1 });
    // `passed` replaces the earlier `swappedWith`; one step is the default.
    expect(entry.after).toEqual({ position: other + 1, passed: [ids[other]] });
  });

  // Each row: the member (0-based), direction, steps asked, the new order, positions before and after, and
  // the members moved past, nearest first.
  it.each([
    ['down several places', 0, 'down', 3, [1, 2, 3, 0, 4], 1, 4, [1, 2, 3]],
    ['up several places', 4, 'up', 3, [0, 4, 1, 2, 3], 5, 2, [3, 2, 1]],
    ['down, clamped at the last place', 2, 'down', 100, [0, 1, 3, 4, 2], 3, 5, [3, 4]],
    ['up, clamped at the first place', 2, 'up', 100, [2, 0, 1, 3, 4], 3, 1, [1, 0]],
    ['down exactly to the end', 0, 'down', 4, [1, 2, 3, 4, 0], 1, 5, [1, 2, 3, 4]],
  ] as const)(
    'moves %s in one save with one audit row',
    async (_name, from, direction, steps, expected, positionBefore, positionAfter, passed) => {
      const ids = await seedFive();
      const id = ids[from] as string;
      expect(await moveMember(db, cityA, id, direction, steps)).toEqual({ ok: true, id, changed: true });
      expect(await activeOrder()).toEqual(numbered(...expected.map((index) => ids[index] as string)));
      const entry = await expectOneAudit('membership.move', id);
      expect(entry.before).toEqual({ position: positionBefore });
      expect(entry.after).toEqual({ position: positionAfter, passed: passed.map((index) => ids[index]) });
    },
  );

  it('counts places among active members only, and renumbers them 1..n', async () => {
    const first = await seedMember('א', 2);
    const former = await seedMember('לשעבר', 3, { status: 'former', effectiveTo: '2026-10-01' });
    const second = await seedMember('ב', 5);
    const third = await seedMember('ג', 9);
    const fourth = await seedMember('ד', 20);
    const formerBefore = await row(former);

    expect(await moveMember(db, cityA, first, 'down', 2)).toMatchObject({ ok: true, changed: true });

    expect(await activeOrder()).toEqual(numbered(second, third, first, fourth));
    expect(await row(former)).toEqual(formerBefore);
    const entry = await expectOneAudit('membership.move', first);
    expect(entry.after).toEqual({ position: 3, passed: [second, third] });
  });

  it.each([
    ['up', 0, 1],
    ['down', 2, 1],
    ['up', 0, 100],
    ['down', 2, 5],
  ] as const)('does nothing moving %s at the end of the list (member %i, %i steps)', async (direction, index, steps) => {
    const ids = await seedThree();
    const before = await snapshot();
    expect(await moveMember(db, cityA, ids[index], direction, steps)).toEqual({
      ok: true,
      id: ids[index],
      changed: false,
    });
    expect(await snapshot()).toEqual(before);
    expect(await audits()).toEqual([]);
  });

  it('skips former members, and repairs gaps and ties into 1..n', async () => {
    const low = '30000000-0000-4000-8000-0000000000b1';
    const high = '30000000-0000-4000-8000-0000000000b2';
    await seedMember('א', 5, { id: low });
    await seedMember('ב', 5, { id: high });
    await seedMember('לשעבר', 7, { status: 'former', effectiveTo: '2026-10-01' });
    const last = await seedMember('ג', 20);

    expect(await moveMember(db, cityA, last, 'up')).toMatchObject({ ok: true, changed: true });
    expect(await activeOrder()).toEqual(numbered(low, last, high));
  });

  it('refuses a former member', async () => {
    await seedThree();
    const id = await seedMember('לשעבר', 4, { status: 'former', effectiveTo: '2026-10-01' });
    const before = await snapshot();
    expect(await moveMember(db, cityA, id, 'up')).toEqual(NOT_FOUND);
    expect(await snapshot()).toEqual(before);
    expect(await audits()).toEqual([]);
  });

  it('serializes many moves of one member: one audit row per real step', async () => {
    const [first, second, third] = await seedThree();
    const results = await Promise.all(Array.from({ length: 6 }, () => moveMember(db, cityA, third, 'up')));
    expect(results.every((result) => result.ok)).toBe(true);
    expect(changedCount(results)).toBe(2);
    expect(await activeOrder()).toEqual(numbered(third, first, second));
    expect(await audits()).toHaveLength(2);
  });

  it('serializes many several-step moves of one member: clamped, one audit row per real change', async () => {
    const ids = await seedFive();
    const last = ids[4] as string;

    const results = await Promise.all(Array.from({ length: 6 }, () => moveMember(db, cityA, last, 'up', 3)));

    expect(results.every((result) => result.ok)).toBe(true);
    // From place 5: three places to 2, then the one place left to 1; the other four find it at the top.
    expect(changedCount(results)).toBe(2);
    expect(await activeOrder()).toEqual(numbered(last, ...ids.slice(0, 4)));
    const moves = (await audits()).map((entry) => ({ before: entry.before, after: entry.after }));
    expect(moves).toHaveLength(2);
    expect(moves).toEqual(
      expect.arrayContaining([
        { before: { position: 5 }, after: { position: 2, passed: [ids[3], ids[2], ids[1]] } },
        { before: { position: 2 }, after: { position: 1, passed: [ids[0]] } },
      ]),
    );
  });

  it('keeps order and audit consistent after several-step moves of different members at once', async () => {
    const ids = await seedFive();

    const results = await Promise.all(
      [...ids, ...ids].map((id, i) => moveMember(db, cityA, id, i % 2 === 0 ? 'down' : 'up', (i % 3) + 1)),
    );

    expect(results.every((result) => result.ok)).toBe(true);
    const order = await activeOrder();
    expect(order.map((entry) => entry.sortOrder)).toEqual([1, 2, 3, 4, 5]);
    expect(order.map((entry) => entry.id).sort()).toEqual([...ids].sort());
    const rows = await audits();
    expect(rows).toHaveLength(changedCount(results));
    for (const entry of rows) {
      const { position: from } = entry.before as { position: number };
      const { position: to, passed } = entry.after as { position: number; passed: string[] };
      expect(passed).toHaveLength(Math.abs(to - from));
      expect(new Set(passed).size).toBe(passed.length);
      expect(passed).not.toContain(entry.targetId);
    }
  });

  it('leaves a consistent order after different moves at the same moment', async () => {
    const ids = [...(await seedThree()), await seedMember('רביעית', 4), await seedMember('חמישי', 5)];
    const results = await Promise.all(
      [...ids, ...ids].map((id, i) => moveMember(db, cityA, id, i % 2 === 0 ? 'down' : 'up')),
    );
    expect(results.every((result) => result.ok)).toBe(true);
    const order = await activeOrder();
    expect(order.map((entry) => entry.sortOrder)).toEqual([1, 2, 3, 4, 5]);
    expect(order.map((entry) => entry.id).sort()).toEqual([...ids].sort());
    expect(await audits()).toHaveLength(changedCount(results));
  });
});

describe('endMember', () => {
  it.each([
    ['today', TODAY],
    ['the start date', '2026-09-01'],
  ])('marks the member former with %s, deletes nothing and audits it', async (_name, date) => {
    const id = await seedMember('יוצא', 1, { effectiveFrom: '2026-09-01' });
    const before = await row(id);

    expect(await endMember(db, cityA, id, date, TODAY)).toEqual({ ok: true, id, changed: true });

    expect(await row(id)).toMatchObject({
      personId: before.personId,
      fullName: before.fullName,
      positionTitle: before.positionTitle,
      effectiveFrom: '2026-09-01',
      effectiveTo: date,
      status: 'former',
    });
    expect((await getCitywideLeadership(db, cityA))?.members).toEqual([]);
    const entry = await expectOneAudit('membership.end', id);
    expect(entry.before).toMatchObject({ sortOrder: before.sortOrder });
    expect(entry.after).toMatchObject({ sortOrder: (await row(id)).sortOrder });
    expect(JSON.stringify(entry.after)).toContain(date);
  });

  const setYearStart = (startsOn: string) =>
    db.update(academicYear).set({ startsOn }).where(eq(academicYear.id, currentA));

  /** Each row: the membership's start, the current year's start, today, the end date asked for. */
  it.each([
    ['unknown start, the day before the year starts', null, '2026-09-01', TODAY, '2026-08-31'],
    ['unknown start, long before the year', null, '2026-09-01', TODAY, '2020-01-01'],
    ['unknown start, a year that starts today', null, '2026-09-01', '2026-09-01', '2026-08-31'],
    ['a start later than the year start', '2026-11-01', '2026-09-01', TODAY, '2026-10-31'],
  ])('refuses a date before the floor: %s', async (_name, effectiveFrom, startsOn, today, date) => {
    await setYearStart(startsOn);
    const id = await seedMember('נשאר', 1, { effectiveFrom });
    const before = await snapshot();
    expect(await endMember(db, cityA, id, date, today)).toEqual({
      ok: false,
      reason: 'invalid',
      errors: { endDate: 'before_start' },
    });
    expect(await snapshot()).toEqual(before);
    expect(await audits()).toEqual([]);
  });

  it.each([
    ['unknown start, the first day of the year', null, '2026-09-01', TODAY, '2026-09-01'],
    ['unknown start, a year that has not started yet', null, '2026-12-04', TODAY, '2020-01-01'],
    ['a known start earlier than the year start', '2025-09-01', '2026-09-01', TODAY, '2026-08-01'],
  ])('allows a date on or after the floor: %s', async (_name, effectiveFrom, startsOn, today, date) => {
    await setYearStart(startsOn);
    const id = await seedMember('יוצא', 1, { effectiveFrom });
    expect(await endMember(db, cityA, id, date, today)).toEqual({ ok: true, id, changed: true });
    expect(await row(id)).toMatchObject({ status: 'former', effectiveFrom, effectiveTo: date });
  });

  it('takes the floor from the current year of the same municipality', async () => {
    await db.update(academicYear).set({ startsOn: '2026-11-01' }).where(eq(academicYear.id, currentB));
    const id = await seedMember('יוצא', 1);
    expect(await endMember(db, cityA, id, '2026-10-01', TODAY)).toEqual({ ok: true, id, changed: true });
  });

  it('leaves an unknown start date unknown', async () => {
    const id = await seedMember('יוצא', 1);
    await endMember(db, cityA, id, '2026-10-01', TODAY);
    expect(await row(id)).toMatchObject({ effectiveFrom: null, effectiveTo: '2026-10-01' });
  });

  it.each([
    ['', 'required'],
    ['2026-12-04', 'future_date'],
    ['2026-02-30', 'invalid_date'],
    ['01/10/2026', 'invalid_date'],
    ['2026-08-31', 'before_start'],
  ])('refuses the end date %j (%s) and writes nothing', async (date, code) => {
    const id = await seedMember('נשאר', 1, { effectiveFrom: '2026-09-01' });
    const before = await snapshot();
    expect(await endMember(db, cityA, id, date, TODAY)).toEqual({ ok: false, reason: 'invalid', errors: { endDate: code } });
    expect(await snapshot()).toEqual(before);
    expect(await audits()).toEqual([]);
  });

  it('does nothing to an already former member: the first end date stays', async () => {
    const id = await seedMember('לשעבר', 1, { status: 'former', effectiveTo: '2026-10-01' });
    const before = await snapshot();
    expect(await endMember(db, cityA, id, TODAY, TODAY)).toEqual({ ok: true, id, changed: false });
    expect(await snapshot()).toEqual(before);
    expect(await audits()).toEqual([]);
  });

  it('ends once when asked many times at the same moment', async () => {
    const [first] = await seedThree();
    const results = await Promise.all(Array.from({ length: 6 }, () => endMember(db, cityA, first, TODAY, TODAY)));
    expect(results.every((result) => result.ok)).toBe(true);
    expect(changedCount(results)).toBe(1);
    await expectOneAudit('membership.end', first);
  });
});

describe('restoreMember', () => {
  it('brings a former member back, last in order, with no end date, and audits it', async () => {
    const id = await seedMember('חוזרת', 1, {
      status: 'former',
      effectiveFrom: '2026-09-01',
      effectiveTo: '2026-10-01',
    });
    const first = await seedMember('ראשון', 1);
    const second = await seedMember('שנייה', 2);
    const { sortOrder: formerSortOrder } = await row(id);

    expect(await restoreMember(db, cityA, id)).toEqual({ ok: true, id, changed: true });

    expect(await row(id)).toMatchObject({ status: 'active', effectiveFrom: '2026-09-01', effectiveTo: null });
    expect((await activeOrder()).map((entry) => entry.id)).toEqual([first, second, id]);
    expect((await row(id)).sortOrder).toBeGreaterThan((await row(second)).sortOrder);
    const entry = await expectOneAudit('membership.restore', id);
    expect(JSON.stringify(entry.before)).toContain('2026-10-01');
    expect(entry.before).toMatchObject({ sortOrder: formerSortOrder });
    expect(entry.after).toMatchObject({ sortOrder: (await row(id)).sortOrder });
  });

  it('does nothing to an active member', async () => {
    const [first] = await seedThree();
    const before = await snapshot();
    expect(await restoreMember(db, cityA, first)).toEqual({ ok: true, id: first, changed: false });
    expect(await snapshot()).toEqual(before);
    expect(await audits()).toEqual([]);
  });

  it('restores once when asked many times at the same moment', async () => {
    await seedThree();
    const id = await seedMember('חוזרת', 4, { status: 'former', effectiveTo: '2026-10-01' });
    const results = await Promise.all(Array.from({ length: 6 }, () => restoreMember(db, cityA, id)));
    expect(results.every((result) => result.ok)).toBe(true);
    expect(changedCount(results)).toBe(1);
    await expectOneAudit('membership.restore', id);
    expect((await activeOrder()).at(-1)?.id).toBe(id);
  });
});

describe('the change and its audit row are one transaction', () => {
  afterAll(dropAuditBlocker);

  it.each<[string, (ids: { active: string; former: string }) => Promise<MemberResult>]>([
    ['addMember', () => addMember(db, cityA, INPUT)],
    ['updateMember', ({ active }) => updateMember(db, cityA, active, INPUT)],
    ['moveMember', ({ active }) => moveMember(db, cityA, active, 'down')],
    ['moveMember several places', ({ active }) => moveMember(db, cityA, active, 'down', 2)],
    ['endMember', ({ active }) => endMember(db, cityA, active, TODAY, TODAY)],
    ['restoreMember', ({ former }) => restoreMember(db, cityA, former)],
  ])('%s writes nothing when the audit row cannot be written', async (_name, write) => {
    const [active] = await seedThree();
    const former = await seedMember('לשעבר', 4, { status: 'former', effectiveTo: '2026-10-01' });
    const before = await snapshot();
    const people = await peopleCount();
    await dropAuditBlocker();
    await db.execute(sql`
      CREATE FUNCTION test_block_audit() RETURNS trigger LANGUAGE plpgsql
      AS $$ BEGIN RAISE EXCEPTION 'audit blocked by the test'; END $$
    `);
    await db.execute(sql`CREATE TRIGGER test_block_audit BEFORE INSERT ON audit_log FOR EACH ROW EXECUTE FUNCTION test_block_audit()`);
    try {
      await expect(write({ active, former })).rejects.toThrow();
    } finally {
      await dropAuditBlocker();
    }
    expect(await snapshot()).toEqual(before);
    expect(await peopleCount()).toBe(people);
  });
});

describe('updateMember never changes what another membership shows', () => {
  /** A second membership of the same person as `id`. */
  async function sharePerson(id: string, options: SeedOptions): Promise<string> {
    const [created] = await db
      .insert(membership)
      .values({
        committeeId: options.committeeId ?? citywideA,
        personId: (await row(id)).personId,
        positionTitle: 'תפקיד אחר',
        sortOrder: 9,
        status: options.status ?? 'active',
        effectiveTo: options.effectiveTo ?? null,
      })
      .returning({ id: membership.id });
    if (!created) throw new Error('membership insert returned no row');
    return created.id;
  }

  const others: [string, SeedOptions][] = [
    ['a past year', { committeeId: pastCitywideA }],
    ['a school committee', { committeeId: schoolA }],
    ['a former membership of this committee', { status: 'former', effectiveTo: '2026-10-01' }],
  ];

  const personRow = async (personId: string) => (await db.select().from(person).where(eq(person.id, personId)))[0];

  it.each(others)('gives this membership a new person when the old one also has %s', async (_where, options) => {
    const id = await seedMember('שם משותף', 1);
    const otherId = await sharePerson(id, options);
    const other = await row(otherId);
    const sharedPerson = await personRow(other.personId);
    const people = await peopleCount();

    expect(await updateMember(db, cityA, id, INPUT)).toEqual({ ok: true, id, changed: true });

    const updated = await row(id);
    expect(updated).toMatchObject({ ...INPUT, committeeId: citywideA, sortOrder: 1, status: 'active' });
    expect(updated.personId).not.toBe(other.personId);
    expect(await personRow(updated.personId)).toMatchObject({ municipalityId: cityA, fullName: INPUT.fullName });
    expect(await peopleCount()).toBe(people + 1);
    expect(await row(otherId)).toEqual(other);
    expect(await personRow(other.personId)).toEqual(sharedPerson);
    const entry = await expectOneAudit('membership.update', id);
    expect(JSON.stringify(entry.before)).toContain('שם משותף');
    expect(JSON.stringify(entry.after)).toContain(INPUT.fullName);
    expect(entry.before).toMatchObject({ personId: other.personId });
    expect(entry.after).toMatchObject({ personId: updated.personId });
  });

  it('renames the person in place when it has no other membership', async () => {
    const id = await seedMember('שם יחיד', 1);
    const { personId } = await row(id);
    const people = await peopleCount();

    await updateMember(db, cityA, id, INPUT);

    expect(await row(id)).toMatchObject({ personId, ...INPUT });
    expect(await peopleCount()).toBe(people);
  });

  it.each(others)('leaves the person alone for a position-only change, with %s', async (_where, options) => {
    const id = await seedMember('שם משותף', 1);
    const otherId = await sharePerson(id, options);
    const other = await row(otherId);
    const { personId } = await row(id);
    const people = await peopleCount();

    // The name differs only by what cleaning removes.
    expect(
      await updateMember(db, cityA, id, { fullName: ' ‏שם משותף ', positionTitle: 'תפקיד מעודכן' }),
    ).toEqual({ ok: true, id, changed: true });

    expect(await row(id)).toMatchObject({ personId, fullName: 'שם משותף', positionTitle: 'תפקיד מעודכן' });
    expect(await row(otherId)).toEqual(other);
    expect(await peopleCount()).toBe(people);
  });

  it('creates one new person when the same rename is sent many times at once', async () => {
    const id = await seedMember('שם משותף', 1);
    const otherId = await sharePerson(id, { committeeId: pastCitywideA });
    const other = await row(otherId);
    const people = await peopleCount();

    const results = await Promise.all(Array.from({ length: 6 }, () => updateMember(db, cityA, id, INPUT)));

    expect(changedCount(results)).toBe(1);
    expect(await peopleCount()).toBe(people + 1);
    expect(await row(otherId)).toEqual(other);
    await expectOneAudit('membership.update', id);
  });

  it('creates no person when the audit row cannot be written', async () => {
    const id = await seedMember('שם משותף', 1);
    await sharePerson(id, { committeeId: pastCitywideA });
    const before = await snapshot();
    const people = await peopleCount();
    await dropAuditBlocker();
    await db.execute(sql`
      CREATE FUNCTION test_block_audit() RETURNS trigger LANGUAGE plpgsql
      AS $$ BEGIN RAISE EXCEPTION 'audit blocked by the test'; END $$
    `);
    await db.execute(sql`CREATE TRIGGER test_block_audit BEFORE INSERT ON audit_log FOR EACH ROW EXECUTE FUNCTION test_block_audit()`);
    try {
      await expect(updateMember(db, cityA, id, INPUT)).rejects.toThrow();
    } finally {
      await dropAuditBlocker();
    }
    expect(await snapshot()).toEqual(before);
    expect(await peopleCount()).toBe(people);
  });
});
