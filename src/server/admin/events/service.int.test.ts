import { inspect } from 'node:util';
import { asc, eq, sql } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { academicYear, auditLog, event, eventType, municipality, school } from '@/db/schema';
import { nameKey } from '@/lib/name-key';
import type { EventInput, EventResult } from '@/server/contracts';
import { listPublicEvents } from '@/server/events';
import { getTestDb, resetDb } from '@/test/db';
import { addEvent, getAdminEvent, listAdminEvents, setEventCancelled, updateEvent } from './service';

const db = getTestDb();

// Synthetic data only.
const cityA = '72000000-0000-4000-8000-000000000001';
const cityB = '72000000-0000-4000-8000-000000000002';
const currentA = '72000000-0000-4000-8000-000000000011';
const pastA = '72000000-0000-4000-8000-000000000012';
const currentB = '72000000-0000-4000-8000-000000000013';
const meetings = '72000000-0000-4000-8000-000000000041';
const foreignType = '72000000-0000-4000-8000-000000000043';
const archivedType = '72000000-0000-4000-8000-000000000044';
const schoolA = '72000000-0000-4000-8000-000000000031';
const schoolB = '72000000-0000-4000-8000-000000000032';
const archivedSchool = '72000000-0000-4000-8000-000000000033';
const UNKNOWN = '72000000-0000-4000-8000-0000000000ff';
const BAD_IDS = ['', 'not-a-uuid', '1', "' OR '1'='1", UNKNOWN, `${UNKNOWN}-extra`, 'abc\u0000'];

const NOW = new Date('2026-12-03T10:00:00Z');
const NOT_FOUND: EventResult = { ok: false, reason: 'not_found' };
const CONTACT = 'SECRET-CONTACT-050-0000000';

const INPUT: EventInput = {
  title: 'מפגש לבדיקה',
  startsAt: '2027-01-05T18:00',
  place: 'אולם לבדיקה',
  description: 'תיאור לבדיקה',
};
const START = new Date('2027-01-05T16:00:00Z');
const END = new Date('2027-01-05T17:30:00Z');
/** What the form no longer has: sent anyway, none of it may be stored. */
const SMUGGLED = {
  typeId: meetings,
  schoolId: schoolA,
  contact: 'SECRET-SMUGGLED-053-2222222',
  representative: 'confirmed',
  endsAt: '2027-01-05T20:00',
  status: 'cancelled',
  municipalityId: cityB,
  academicYearId: currentB,
};

beforeEach(async () => {
  await resetDb(db);
  await db.insert(municipality).values([
    { id: cityA, slug: 'admin-events-a', name: 'עיר א' },
    { id: cityB, slug: 'admin-events-b', name: 'עיר ב' },
  ]);
  const dates = { startsOn: '2026-09-01', endsOn: '2027-08-31' };
  await db.insert(academicYear).values([
    { id: currentA, municipalityId: cityA, label: 'שנה נוכחית', ...dates, isCurrent: true },
    { id: pastA, municipalityId: cityA, label: 'שנה קודמת', startsOn: '2025-09-01', endsOn: '2026-08-31' },
    { id: currentB, municipalityId: cityB, label: 'שנה נוכחית', ...dates, isCurrent: true },
  ]);
  const named = (name: string) => ({ name, nameKey: nameKey(name) });
  await db.insert(school).values([
    { id: schoolA, municipalityId: cityA, ...named('בית ספר אלון לבדיקה') },
    { id: schoolB, municipalityId: cityB, ...named('של עיר ב') },
    { id: archivedSchool, municipalityId: cityA, ...named('בית ספר בארכיון'), status: 'archived' },
  ]);
  await db.insert(eventType).values([
    { id: meetings, municipalityId: cityA, ...named('ישיבות לבדיקה') },
    { id: foreignType, municipalityId: cityB, ...named('סוג של עיר ב') },
    { id: archivedType, municipalityId: cityA, ...named('סוג בארכיון'), status: 'archived' },
  ]);
});

const types = () => db.select().from(eventType).orderBy(asc(eventType.id));
const events = () => db.select().from(event).orderBy(asc(event.id));
const audits = () => db.select().from(auditLog).orderBy(asc(auditLog.createdAt));

/** Equal snapshots mean nothing changed. */
async function snapshot() {
  return { types: await types(), events: await events(), audits: await audits() };
}

async function eventRow(id: string) {
  const found = (await events()).find((entry) => entry.id === id);
  if (!found) throw new Error(`No event ${id}`);
  return found;
}

function idFrom(result: EventResult): string {
  expect(result).toMatchObject({ ok: true, changed: true });
  if (!result.ok) throw new Error('Expected a successful save');
  return result.id;
}

const changedCount = (results: EventResult[]) => results.filter((result) => result.ok && result.changed).length;
const invalid = (errors: object) => ({ ok: false, reason: 'invalid', errors });
const six = <T>(run: () => Promise<T>) => Promise.all(Array.from({ length: 6 }, run));

/**
 * An event written directly, so that it leaves no audit row. By default one from before D-040, which holds every
 * column the form no longer has, except the end time.
 */
async function seedEvent(values: Partial<typeof event.$inferInsert> = {}): Promise<string> {
  const [row] = await db
    .insert(event)
    .values({
      municipalityId: cityA,
      academicYearId: currentA,
      typeId: meetings,
      schoolId: schoolA,
      title: INPUT.title,
      startsAt: new Date('2027-01-05T16:00:00Z'),
      endsAt: null,
      place: INPUT.place,
      description: INPUT.description,
      contact: CONTACT,
      representative: 'confirmed',
      updatedAt: new Date('2026-10-01T00:00:00Z'),
      ...values,
    })
    .returning({ id: event.id });
  if (!row) throw new Error('event insert returned no row');
  return row.id;
}

async function expectOneAudit(action: string, targetType: 'event', targetId: string) {
  const rows = await audits();
  expect(rows).toHaveLength(1);
  const [entry] = rows;
  if (!entry) throw new Error('No audit row');
  expect(entry).toMatchObject({ municipalityId: cityA, actor: 'admin', action, targetType, targetId });
  return entry;
}

async function expectNoContactInAudit() {
  const text = JSON.stringify(await audits());
  expect(text).not.toContain('SECRET-');
}

describe('addEvent', () => {
  it("stores an untyped event in the current year of the server's municipality, and audits it", async () => {
    const id = idFrom(await addEvent(db, cityA, { ...INPUT, title: ' \u200fמפגש לבדיקה ' }));
    expect(await eventRow(id)).toMatchObject({
      municipalityId: cityA,
      academicYearId: currentA,
      typeId: null,
      schoolId: null,
      title: 'מפגש לבדיקה',
      startsAt: START,
      endsAt: null,
      place: INPUT.place,
      description: INPUT.description,
      contact: null,
      representative: 'missing',
      status: 'scheduled',
    });
    const entry = await expectOneAudit('event.add', 'event', id);
    expect(entry.before).toBeNull();
    expect(entry.after).toEqual({
      title: 'מפגש לבדיקה',
      startsAt: START.toISOString(),
      place: INPUT.place,
      description: INPUT.description,
      status: 'scheduled',
    });
  });

  it('needs no event type in the municipality at all', async () => {
    await db.delete(eventType);
    const id = idFrom(await addEvent(db, cityA, INPUT));
    expect((await eventRow(id)).typeId).toBeNull();
    expect(await listAdminEvents(db, cityA, NOW)).toMatchObject([{ id, title: INPUT.title }]);
    expect(await getAdminEvent(db, cityA, id, NOW)).toMatchObject({ id });
    expect(await listPublicEvents(db, cityA, NOW)).toMatchObject([{ id }]);
  });

  it('takes nothing but the four fields from a caller', async () => {
    const id = idFrom(await addEvent(db, cityA, { ...INPUT, ...SMUGGLED } as EventInput));
    expect(await eventRow(id)).toMatchObject({
      municipalityId: cityA,
      academicYearId: currentA,
      typeId: null,
      schoolId: null,
      contact: null,
      representative: 'missing',
      endsAt: null,
      status: 'scheduled',
    });
    await expectNoContactInAudit();
  });

  it('stores null for an empty description', async () => {
    const id = idFrom(await addEvent(db, cityA, { ...INPUT, description: ' \u200f ' }));
    expect(await eventRow(id)).toMatchObject({ place: INPUT.place, description: null });
  });

  it.each<[string, Partial<EventInput>, object]>([
    ['an empty title', { title: '\u200f' }, { title: 'required' }],
    ['no moment', { startsAt: '' }, { startsAt: 'required' }],
    ['a date without a time', { startsAt: '2027-01-05' }, { startsAt: 'invalid_date' }],
    ['a skipped time', { startsAt: '2027-03-26T02:30' }, { startsAt: 'invalid_date' }],
    ['a long place', { place: 'א'.repeat(121) }, { place: 'too_long' }],
    ['a long description', { description: 'א'.repeat(1001) }, { description: 'too_long' }],
    ['an empty place', { place: '' }, { place: 'required' }],
    ['a place of spaces', { place: ' \u00a0\t ' }, { place: 'required' }],
    ['an invisible-only place', { place: '\u200f\u200b\u2800\u0000' }, { place: 'required' }],
    ['no place and no title', { title: '', place: '' }, { title: 'required', place: 'required' }],
  ])('refuses %s and writes nothing', async (_case, overrides, errors) => {
    const before = await snapshot();
    expect(await addEvent(db, cityA, { ...INPUT, ...overrides })).toEqual(invalid(errors));
    expect(await snapshot()).toEqual(before);
  });

  it('answers not_found without a current year', async () => {
    await db.update(academicYear).set({ isCurrent: false }).where(eq(academicYear.id, currentA));
    const before = await snapshot();
    expect(await addEvent(db, cityA, INPUT)).toEqual(NOT_FOUND);
    expect(await snapshot()).toEqual(before);
  });

  it("adds to the other municipality's own year, out of this one's reach", async () => {
    const id = idFrom(await addEvent(db, cityB, INPUT));
    expect(await eventRow(id)).toMatchObject({ municipalityId: cityB, academicYearId: currentB, typeId: null });
    expect((await audits())[0]).toMatchObject({ municipalityId: cityB, targetId: id });
    const before = await snapshot();
    expect(await listAdminEvents(db, cityA, NOW)).toEqual([]);
    expect(await listPublicEvents(db, cityA, NOW)).toEqual([]);
    expect(await getAdminEvent(db, cityA, id, NOW)).toBeNull();
    expect(await updateEvent(db, cityA, id, { ...INPUT, title: 'פריצה' })).toEqual(NOT_FOUND);
    expect(await setEventCancelled(db, cityA, id, true)).toEqual(NOT_FOUND);
    expect(await snapshot()).toEqual(before);
  });
});

describe('updateEvent', () => {
  const update = (id: string, overrides: Partial<EventInput> = {}) => updateEvent(db, cityA, id, { ...INPUT, ...overrides });

  it('changes nothing for the same values, also after cleaning and with seconds', async () => {
    const id = await seedEvent();
    const before = await snapshot();
    expect(await update(id)).toEqual({ ok: true, id, changed: false });
    expect(
      await update(id, { title: `  \u200f${INPUT.title} `, place: `${INPUT.place}\u200b`, startsAt: `${INPUT.startsAt}:00` }),
    ).toEqual({ ok: true, id, changed: false });
    expect(await snapshot()).toEqual(before);
  });

  it.each<[string, Partial<EventInput>]>([
    ['date', { startsAt: '2027-01-06T18:00' }],
    ['time', { startsAt: '2027-01-05T17:00' }],
    ['place', { place: 'מקום אחר' }],
  ])('marks a new %s as changed', async (_case, overrides) => {
    const id = await seedEvent();
    expect(await update(id, overrides)).toEqual({ ok: true, id, changed: true });
    const after = await eventRow(id);
    expect(after.status).toBe('changed');
    expect(after.updatedAt.getTime()).toBeGreaterThan(Date.parse('2026-10-01T00:00:00Z'));
    const entry = await expectOneAudit('event.update', 'event', id);
    expect(entry.before).toMatchObject({ status: 'scheduled' });
    expect(entry.after).toMatchObject({ status: 'changed' });
  });

  it.each<[string, Partial<EventInput>]>([
    ['title', { title: 'כותרת חדשה' }],
    ['description', { description: 'תיאור אחר' }],
  ])('keeps the status when only the %s changes, and audits only that', async (_case, overrides) => {
    const id = await seedEvent();
    expect(await update(id, overrides)).toEqual({ ok: true, id, changed: true });
    expect((await eventRow(id)).status).toBe('scheduled');
    const entry = await expectOneAudit('event.update', 'event', id);
    const [field] = Object.keys(overrides) as (keyof EventInput)[];
    if (!field) throw new Error('No field');
    expect(entry.before).toEqual({ [field]: INPUT[field] });
    expect(entry.after).toEqual(overrides);
    await expectNoContactInAudit();
  });

  it('audits the old and new moment and status, and no other value', async () => {
    const id = await seedEvent();
    await update(id, { startsAt: '2027-01-05T17:00' });
    const entry = await expectOneAudit('event.update', 'event', id);
    expect(entry.before).toEqual({ startsAt: START.toISOString(), status: 'scheduled' });
    expect(entry.after).toEqual({ startsAt: '2027-01-05T15:00:00.000Z', status: 'changed' });
  });

  it('leaves the columns the form no longer has as they were, and clears the end time', async () => {
    const id = await seedEvent({ endsAt: END });
    const next = { title: 'כותרת חדשה', startsAt: '2027-01-06T19:00', place: 'מקום אחר', description: 'תיאור אחר' };
    expect(await updateEvent(db, cityA, id, { ...SMUGGLED, typeId: archivedType, ...next } as EventInput)).toEqual({
      ok: true,
      id,
      changed: true,
    });
    expect(await eventRow(id)).toMatchObject({
      municipalityId: cityA,
      academicYearId: currentA,
      typeId: meetings,
      schoolId: schoolA,
      contact: CONTACT,
      representative: 'confirmed',
      endsAt: null,
      startsAt: new Date('2027-01-06T17:00:00Z'),
      status: 'changed',
    });
    const entry = await expectOneAudit('event.update', 'event', id);
    for (const side of [entry.before, entry.after]) {
      expect(Object.keys(side as object).sort()).toEqual(['description', 'endsAt', 'place', 'startsAt', 'status', 'title']);
    }
    expect(entry.before).toMatchObject({ endsAt: END.toISOString() });
    expect(entry.after).toMatchObject({ endsAt: null });
    await expectNoContactInAudit();
  });

  // The old end would be before the new start: the database refuses that unless the end is cleared with the move.
  it('moves an event past its old end time', async () => {
    const id = await seedEvent({ endsAt: END });
    expect(await update(id, { startsAt: '2027-02-01T18:00' })).toEqual({ ok: true, id, changed: true });
    expect(await eventRow(id)).toMatchObject({ startsAt: new Date('2027-02-01T16:00:00Z'), endsAt: null });
  });

  // Clearing a stored end time loses data, so it is audited, once; without one the key is never there.
  it('clears the end time on a save with the same values, audited, without calling the event changed', async () => {
    const id = await seedEvent({ endsAt: END });
    expect(await update(id)).toMatchObject({ ok: true, id });
    expect(await eventRow(id)).toMatchObject({ endsAt: null, status: 'scheduled', startsAt: START });
    const entry = await expectOneAudit('event.update', 'event', id);
    expect(entry.before).toEqual({ endsAt: END.toISOString() });
    expect(entry.after).toEqual({ endsAt: null });

    expect(await update(id)).toEqual({ ok: true, id, changed: false });
    expect(await audits()).toHaveLength(1);
  });

  it('audits the cleared end time once when sent many times at once', async () => {
    const id = await seedEvent({ endsAt: END });
    const results = await six(() => update(id));
    expect(results.every((result) => result.ok)).toBe(true);
    expect((await expectOneAudit('event.update', 'event', id)).before).toEqual({ endsAt: END.toISOString() });
  });

  it('keeps an untyped event untyped', async () => {
    const id = await seedEvent({ typeId: null, schoolId: null, contact: null, representative: 'missing' });
    expect(await update(id, { title: 'כותרת חדשה' })).toEqual({ ok: true, id, changed: true });
    expect(await eventRow(id)).toMatchObject({
      title: 'כותרת חדשה',
      typeId: null,
      schoolId: null,
      contact: null,
      representative: 'missing',
    });
  });

  it("keeps an old event's archived type and school", async () => {
    const id = await seedEvent({ typeId: archivedType, schoolId: archivedSchool });
    expect(await update(id, { title: 'כותרת חדשה' })).toEqual({ ok: true, id, changed: true });
    expect(await eventRow(id)).toMatchObject({ typeId: archivedType, schoolId: archivedSchool, title: 'כותרת חדשה' });
  });

  it('keeps "changed" through a later change of the title', async () => {
    const id = await seedEvent({ status: 'changed' });
    await update(id, { title: 'כותרת חדשה' });
    expect((await eventRow(id)).status).toBe('changed');
  });

  it('leaves a cancelled event cancelled when its time and place change', async () => {
    const id = await seedEvent({ status: 'cancelled' });
    expect(await update(id, { startsAt: '2027-01-05T17:00', place: 'מקום אחר' })).toEqual({ ok: true, id, changed: true });
    expect(await eventRow(id)).toMatchObject({ status: 'cancelled', place: 'מקום אחר' });
  });

  it.each<[string, Partial<EventInput>, object]>([
    ['an empty title', { title: '' }, { title: 'required' }],
    ['a skipped time', { startsAt: '2027-03-26T02:30' }, { startsAt: 'invalid_date' }],
    ['a long place', { place: 'א'.repeat(121) }, { place: 'too_long' }],
    ['a removed place', { place: '' }, { place: 'required' }],
    ['a place of spaces', { place: ' \u00a0\t ' }, { place: 'required' }],
    ['an invisible-only place', { place: '\u200f\u200b\u2800\u0000' }, { place: 'required' }],
    [
      'no place with other bad fields',
      { title: '', place: '', description: 'א'.repeat(1001) },
      { title: 'required', place: 'required', description: 'too_long' },
    ],
  ])('refuses %s and writes nothing', async (_case, overrides, errors) => {
    const id = await seedEvent({ endsAt: END });
    const before = await snapshot();
    expect(await update(id, overrides)).toEqual(invalid(errors));
    expect(await snapshot()).toEqual(before);
  });

  it('writes one change when sent many times at once', async () => {
    const id = await seedEvent();
    const results = await six(() => update(id, { startsAt: '2027-01-05T17:00' }));
    expect(results.every((result) => result.ok)).toBe(true);
    expect(changedCount(results)).toBe(1);
    await expectOneAudit('event.update', 'event', id);
  });
});

describe('setEventCancelled', () => {
  const cancel = (id: string, cancelled: boolean) => setEventCancelled(db, cityA, id, cancelled);

  it.each(['scheduled', 'changed'] as const)('cancels a %s event once, and un-cancelling says "changed"', async (status) => {
    const id = await seedEvent({ status });
    expect(await cancel(id, true)).toEqual({ ok: true, id, changed: true });
    expect((await eventRow(id)).status).toBe('cancelled');
    const entry = await expectOneAudit('event.cancel', 'event', id);
    expect(entry.before).toEqual({ status });
    expect(entry.after).toEqual({ status: 'cancelled' });
    expect(await cancel(id, true)).toEqual({ ok: true, id, changed: false });
    expect(await audits()).toHaveLength(1);

    expect(await cancel(id, false)).toEqual({ ok: true, id, changed: true });
    expect((await eventRow(id)).status).toBe('changed');
    expect(await cancel(id, false)).toEqual({ ok: true, id, changed: false });
    expect((await audits()).map((row) => row.action).sort()).toEqual(['event.cancel', 'event.restore']);
    await expectNoContactInAudit();
  });

  it.each(['missing', 'assigned', 'confirmed'] as const)(
    'changes only the status of an old event with the representative "%s"',
    async (representative) => {
      const id = await seedEvent({ representative, endsAt: END });
      const kept: Partial<typeof event.$inferSelect> = await eventRow(id);
      delete kept.status;
      delete kept.updatedAt;
      await cancel(id, true);
      expect(await eventRow(id)).toMatchObject(kept);
      await cancel(id, false);
      expect(await eventRow(id)).toMatchObject(kept);
      const restore = (await audits()).find((row) => row.action === 'event.restore');
      expect(restore?.before).toEqual({ status: 'cancelled' });
      expect(restore?.after).toEqual({ status: 'changed' });
    },
  );

  it('cancels and restores an untyped event', async () => {
    const id = await seedEvent({ typeId: null });
    expect(await cancel(id, true)).toEqual({ ok: true, id, changed: true });
    expect(await cancel(id, false)).toEqual({ ok: true, id, changed: true });
    expect(await eventRow(id)).toMatchObject({ typeId: null, status: 'changed' });
  });

  it.each(['scheduled', 'changed'] as const)('does nothing to restore a %s event that was not cancelled', async (status) => {
    const id = await seedEvent({ status });
    const before = await snapshot();
    expect(await cancel(id, false)).toEqual({ ok: true, id, changed: false });
    expect(await snapshot()).toEqual(before);
  });

  it('cancels once when sent many times at once', async () => {
    const id = await seedEvent();
    const results = await six(() => cancel(id, true));
    expect(results.every((result) => result.ok)).toBe(true);
    expect(changedCount(results)).toBe(1);
    await expectOneAudit('event.cancel', 'event', id);
  });
});

// D-043: no migration, so events saved without a place stay as they are until they are edited.
describe('an event saved without a place', () => {
  it('still reads with a null place', async () => {
    const id = await seedEvent({ place: null });
    expect(await getAdminEvent(db, cityA, id, NOW)).toMatchObject({ id, place: null });
    expect(await listAdminEvents(db, cityA, NOW)).toMatchObject([{ id, place: null }]);
    expect(await listPublicEvents(db, cityA, NOW)).toMatchObject([{ id, place: null }]);
  });

  it('can be cancelled and restored, and keeps its null place', async () => {
    const id = await seedEvent({ place: null });
    expect(await setEventCancelled(db, cityA, id, true)).toEqual({ ok: true, id, changed: true });
    expect(await eventRow(id)).toMatchObject({ place: null, status: 'cancelled' });
    expect(await setEventCancelled(db, cityA, id, false)).toEqual({ ok: true, id, changed: true });
    expect(await eventRow(id)).toMatchObject({ place: null, status: 'changed' });
    expect(await listPublicEvents(db, cityA, NOW)).toMatchObject([{ id, place: null }]);
    expect((await audits()).map((row) => row.action).sort()).toEqual(['event.cancel', 'event.restore']);
  });

  it.each<[string, Partial<EventInput>]>([
    ['unchanged', {}],
    ['with a new title', { title: 'כותרת חדשה' }],
    ['with a new time', { startsAt: '2027-01-05T17:00' }],
  ])('cannot be saved again without one, %s', async (_case, overrides) => {
    // The end time would be cleared by any accepted save.
    const id = await seedEvent({ place: null, endsAt: END });
    const before = await snapshot();
    expect(await updateEvent(db, cityA, id, { ...INPUT, ...overrides, place: '' })).toEqual(invalid({ place: 'required' }));
    expect(await snapshot()).toEqual(before);
  });

  it('is saved once a place is given, as a change of place', async () => {
    const id = await seedEvent({ place: null });
    expect(await updateEvent(db, cityA, id, INPUT)).toEqual({ ok: true, id, changed: true });
    expect(await eventRow(id)).toMatchObject({ place: INPUT.place, status: 'changed' });
    const entry = await expectOneAudit('event.update', 'event', id);
    expect(entry.before).toEqual({ place: null, status: 'scheduled' });
    expect(entry.after).toEqual({ place: INPUT.place, status: 'changed' });
  });
});

describe('only events of this municipality and its current year', () => {
  it('lists and gets them with the admin fields only, untyped ones too', async () => {
    const id = await seedEvent();
    const untyped = await seedEvent({ typeId: null, startsAt: new Date('2027-01-06T16:00:00Z') });
    await seedEvent({ academicYearId: pastA });
    await seedEvent({ municipalityId: cityB, academicYearId: currentB, typeId: foreignType, schoolId: schoolB });
    await seedEvent({ municipalityId: cityB, academicYearId: currentB, typeId: null, schoolId: null });
    const expected = {
      id,
      title: INPUT.title,
      date: '2027-01-05',
      startTime: '18:00',
      place: INPUT.place,
      description: INPUT.description,
      status: 'scheduled',
      past: false,
    };
    const second = { ...expected, id: untyped, date: '2027-01-06' };
    expect(await listAdminEvents(db, cityA, NOW)).toEqual([expected, second]);
    expect(await getAdminEvent(db, cityA, id, NOW)).toEqual(expected);
    expect(await getAdminEvent(db, cityA, untyped, NOW)).toEqual(second);
    expect(await getAdminEvent(db, cityA, id, new Date('2027-02-01T00:00:00Z'))).toMatchObject({ past: true });
    expect(await listAdminEvents(db, cityB, NOW)).toHaveLength(2);
  });

  it("refuses another municipality's, a past year's and malformed ids", async () => {
    const foreign = await seedEvent({ municipalityId: cityB, academicYearId: currentB, typeId: foreignType, schoolId: schoolB });
    const foreignUntyped = await seedEvent({ municipalityId: cityB, academicYearId: currentB, typeId: null, schoolId: null });
    const old = await seedEvent({ academicYearId: pastA });
    const before = await snapshot();
    for (const id of [foreign, foreignUntyped, old, ...BAD_IDS]) {
      expect(await getAdminEvent(db, cityA, id, NOW)).toBeNull();
      expect(await updateEvent(db, cityA, id, { ...INPUT, title: 'פריצה' })).toEqual(NOT_FOUND);
      expect(await setEventCancelled(db, cityA, id, true)).toEqual(NOT_FOUND);
    }
    expect(await snapshot()).toEqual(before);
  });

  it('refuses every event without a current year', async () => {
    const id = await seedEvent();
    await db.update(academicYear).set({ isCurrent: false }).where(eq(academicYear.id, currentA));
    const before = await snapshot();
    expect(await listAdminEvents(db, cityA, NOW)).toEqual([]);
    expect(await getAdminEvent(db, cityA, id, NOW)).toBeNull();
    expect(await updateEvent(db, cityA, id, { ...INPUT, title: 'אחר' })).toEqual(NOT_FOUND);
    expect(await setEventCancelled(db, cityA, id, true)).toEqual(NOT_FOUND);
    expect(await snapshot()).toEqual(before);
  });
});

describe('the change and its audit row are one transaction', () => {
  async function dropBlocker(): Promise<void> {
    await db.execute(sql`DROP TRIGGER IF EXISTS test_block_audit ON audit_log`);
    await db.execute(sql`DROP FUNCTION IF EXISTS test_block_audit()`);
  }

  afterAll(dropBlocker);

  type Seeded = { open: string; cancelled: string };

  const WRITES: [string, (ids: Seeded) => Promise<unknown>][] = [
    ['addEvent', () => addEvent(db, cityA, INPUT)],
    ['updateEvent', ({ open }) => updateEvent(db, cityA, open, { ...INPUT, startsAt: '2027-01-05T17:00' })],
    ['cancel', ({ open }) => setEventCancelled(db, cityA, open, true)],
    ['restore', ({ cancelled }) => setEventCancelled(db, cityA, cancelled, false)],
  ];

  it.each(WRITES)('%s writes nothing when the audit row cannot be written', async (_name, write) => {
    const ids = { open: await seedEvent(), cancelled: await seedEvent({ status: 'cancelled' }) };
    const before = await snapshot();
    await dropBlocker();
    await db.execute(sql`
      CREATE FUNCTION test_block_audit() RETURNS trigger LANGUAGE plpgsql
      AS $$ BEGIN RAISE EXCEPTION 'audit blocked by the test'; END $$
    `);
    await db.execute(
      sql`CREATE TRIGGER test_block_audit BEFORE INSERT ON audit_log FOR EACH ROW EXECUTE FUNCTION test_block_audit()`,
    );
    try {
      await expect(write(ids)).rejects.toThrow();
    } finally {
      await dropBlocker();
    }
    expect(await snapshot()).toEqual(before);
  });
});

// Rulings after review (docs/superpowers/plans/2026-12-03-events.md).

describe('only dates within the current academic year (ruling 2)', () => {
  // The current year is 2026-09-01..2027-08-31; '2026-01-05' is inside the past year only.
  const OUTSIDE = ['2026-08-31T23:59', '2027-09-01T00:00', '2026-01-05T18:00', '2099-01-05T18:00'];
  const REFUSED = invalid({ startsAt: 'outside_year' });

  it.each(OUTSIDE)('refuses to add or move an event to %s, writing nothing', async (startsAt) => {
    const id = await seedEvent({ endsAt: END });
    const before = await snapshot();
    expect(await addEvent(db, cityA, { ...INPUT, startsAt })).toEqual(REFUSED);
    expect(await updateEvent(db, cityA, id, { ...INPUT, startsAt })).toEqual(REFUSED);
    expect(await snapshot()).toEqual(before);
  });

  // Israel's date counts: just after midnight on the first day is still the day before in UTC.
  it.each([
    ['the first day', '2026-09-01T00:30'],
    ['the last day', '2027-08-31T23:59'],
  ])('accepts %s of the year', async (_case, startsAt) => {
    const id = await seedEvent();
    expect(await addEvent(db, cityA, { ...INPUT, startsAt })).toMatchObject({ ok: true, changed: true });
    expect(await updateEvent(db, cityA, id, { ...INPUT, startsAt })).toEqual({ ok: true, id, changed: true });
  });
});

describe('a database failure while writing an event carries no query parameters (ruling 3)', () => {
  async function dropBlocker(): Promise<void> {
    await db.execute(sql`DROP TRIGGER IF EXISTS test_block_event ON event`);
    await db.execute(sql`DROP FUNCTION IF EXISTS test_block_event()`);
  }

  afterAll(dropBlocker);

  type Seeded = { open: string; cancelled: string };
  const DESCRIPTION = 'SECRET-DESCRIPTION';

  const WRITES: [string, (ids: Seeded) => Promise<unknown>][] = [
    ['addEvent', () => addEvent(db, cityA, { ...INPUT, description: DESCRIPTION })],
    ['updateEvent', ({ open }) => updateEvent(db, cityA, open, { ...INPUT, description: DESCRIPTION })],
    ['cancel', ({ open }) => setEventCancelled(db, cityA, open, true)],
    ['restore', ({ cancelled }) => setEventCancelled(db, cityA, cancelled, false)],
  ];

  it.each(WRITES)('%s throws only the database code', async (_name, write) => {
    const ids = { open: await seedEvent(), cancelled: await seedEvent({ status: 'cancelled' }) };
    const before = await snapshot();
    await dropBlocker();
    // The database's own message and detail quote the row, as a real constraint failure can.
    await db.execute(sql`
      CREATE FUNCTION test_block_event() RETURNS trigger LANGUAGE plpgsql
      AS $$ BEGIN
        RAISE EXCEPTION 'blocked by the test: % %', NEW.contact, NEW.description
          USING ERRCODE = '23514', DETAIL = concat(NEW.contact, ' ', NEW.description);
      END $$
    `);
    await db.execute(
      sql`CREATE TRIGGER test_block_event BEFORE INSERT OR UPDATE ON event FOR EACH ROW EXECUTE FUNCTION test_block_event()`,
    );
    let thrown: unknown;
    try {
      await write(ids);
    } catch (error) {
      thrown = error;
    } finally {
      await dropBlocker();
    }

    expect(thrown).toBeInstanceOf(Error);
    const error = thrown as Error;
    expect(error.message).toContain('23514');
    // Everything a log would print: message, stack, own properties and causes.
    const printed = inspect(error, { depth: 10, showHidden: true });
    for (const secret of ['SECRET-', INPUT.title, 'blocked by the test', 'Failed query', 'params']) {
      expect(printed).not.toContain(secret);
    }
    expect(error.cause).toBeUndefined();
    expect(await snapshot()).toEqual(before);
  });
});
