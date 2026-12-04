import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { academicYear, event, eventType, municipality, school } from '@/db/schema';
import { nameKey } from '@/lib/name-key';
import { getTestDb, resetDb } from '@/test/db';
import * as publicReads from './events';
import { listPublicEvents } from './events';

const db = getTestDb();

// Synthetic data only.
const cityA = '71000000-0000-4000-8000-000000000001';
const cityB = '71000000-0000-4000-8000-000000000002';
const currentA = '71000000-0000-4000-8000-000000000011';
const pastA = '71000000-0000-4000-8000-000000000012';
const currentB = '71000000-0000-4000-8000-000000000013';
const meetings = '71000000-0000-4000-8000-000000000041';
const openDays = '71000000-0000-4000-8000-000000000042';
const foreignType = '71000000-0000-4000-8000-000000000043';
const schoolA = '71000000-0000-4000-8000-000000000031';
const schoolB = '71000000-0000-4000-8000-000000000032';
const UNKNOWN = '71000000-0000-4000-8000-0000000000ff';

const NOW = new Date('2027-01-10T10:00:00Z');
const at = (iso: string) => new Date(iso);
const uuid = (n: number) => `71000000-0000-4000-8000-${String(100 + n).padStart(12, '0')}`;

beforeEach(async () => {
  await resetDb(db);
  await db.insert(municipality).values([
    { id: cityA, slug: 'public-events-a', name: 'עיר א' },
    { id: cityB, slug: 'public-events-b', name: 'עיר ב' },
  ]);
  const dates = { startsOn: '2026-09-01', endsOn: '2027-08-31' };
  await db.insert(academicYear).values([
    { id: currentA, municipalityId: cityA, label: 'שנה נוכחית', ...dates, isCurrent: true },
    { id: pastA, municipalityId: cityA, label: 'שנה קודמת', startsOn: '2025-09-01', endsOn: '2026-08-31' },
    { id: currentB, municipalityId: cityB, label: 'שנה נוכחית', ...dates, isCurrent: true },
  ]);
  await db.insert(school).values([
    { id: schoolA, municipalityId: cityA, name: 'בית ספר אלון לבדיקה', nameKey: nameKey('בית ספר אלון לבדיקה') },
    { id: schoolB, municipalityId: cityB, name: 'של עיר ב', nameKey: nameKey('של עיר ב') },
  ]);
  await db.insert(eventType).values([
    { id: meetings, municipalityId: cityA, name: 'ישיבות לבדיקה', nameKey: nameKey('ישיבות לבדיקה') },
    { id: openDays, municipalityId: cityA, name: 'ימים פתוחים לבדיקה', nameKey: nameKey('ימים פתוחים לבדיקה') },
    { id: foreignType, municipalityId: cityB, name: 'סוג של עיר ב', nameKey: nameKey('סוג של עיר ב') },
  ]);
});

type Seed = Partial<typeof event.$inferInsert>;

async function seedEvent(n: number, values: Seed = {}): Promise<string> {
  const id = uuid(n);
  await db.insert(event).values({
    id,
    municipalityId: cityA,
    academicYearId: currentA,
    typeId: meetings,
    title: `אירוע ${n}`,
    startsAt: at('2027-01-20T16:00:00Z'),
    ...values,
  });
  return id;
}

const span = (start: string, end: string | null): Seed => ({ startsAt: at(start), endsAt: end === null ? null : at(end) });

const list = (now = NOW, municipalityId = cityA) => listPublicEvents(db, municipalityId, now);

async function byId(id: string, now = NOW) {
  const found = (await list(now)).find((entry) => entry.id === id);
  if (!found) throw new Error(`No event ${id}`);
  return found;
}

describe('the schema', () => {
  it('gives an event no representative and the status scheduled by default, and a type is active', async () => {
    await seedEvent(1);
    const [row] = await db.select().from(event);
    expect(row).toMatchObject({ representative: 'missing', status: 'scheduled', schoolId: null, endsAt: null, contact: null });
    expect(row?.createdAt).toBeInstanceOf(Date);
    expect(row?.updatedAt).toBeInstanceOf(Date);
    expect((await db.select().from(eventType)).every((type) => type.status === 'active')).toBe(true);
  });

  it('holds an event without a type, still within its own municipality', async () => {
    await expect(seedEvent(1, { typeId: null })).resolves.toBeTruthy();
    const [row] = await db.select().from(event);
    expect(row?.typeId).toBeNull();
    await expect(seedEvent(2, { typeId: null, academicYearId: currentB })).rejects.toThrow();
    await expect(seedEvent(3, { typeId: null, schoolId: schoolB })).rejects.toThrow();
    await expect(seedEvent(4, { typeId: null, municipalityId: UNKNOWN })).rejects.toThrow();
    expect(await db.$count(event)).toBe(1);
  });

  it.each<[string, Seed]>([
    ["another municipality's type", { typeId: foreignType }],
    ["another municipality's year", { academicYearId: currentB }],
    ["another municipality's school", { schoolId: schoolB }],
    ['an end equal to the start', span('2027-01-20T16:00:00Z', '2027-01-20T16:00:00Z')],
    ['an end before the start', span('2027-01-20T16:00:00Z', '2027-01-20T15:00:00Z')],
    ['a long title', { title: 'א'.repeat(121) }],
    ['a long place', { place: 'א'.repeat(121) }],
    ['a long description', { description: 'א'.repeat(1001) }],
    ['a long contact', { contact: 'א'.repeat(121) }],
    ['an unknown representative', { representative: 'maybe' as 'missing' }],
    ['an unknown status', { status: 'deleted' as 'scheduled' }],
  ])('refuses %s', async (_case, values) => {
    await expect(seedEvent(1, values)).rejects.toThrow();
    expect(await db.$count(event)).toBe(0);
  });

  it('keeps a type name key unique in a municipality only, and limits the name and status', async () => {
    const insert = (municipalityId: string, name: string, status: 'active' | 'archived' = 'active') =>
      db.insert(eventType).values({ municipalityId, name, nameKey: nameKey(name), status });
    await expect(insert(cityA, 'ישיבות לבדיקה', 'archived')).rejects.toThrow();
    await expect(insert(cityA, 'א'.repeat(61))).rejects.toThrow();
    await expect(insert(cityA, 'אחר', 'deleted' as 'active')).rejects.toThrow();
    await expect(insert(cityB, 'ישיבות לבדיקה')).resolves.toBeTruthy();
  });
});

describe('listPublicEvents', () => {
  it('is the only public read of events: nothing about types is left', () => {
    expect(Object.keys(publicReads).sort()).toEqual(['listPublicEvents']);
  });

  it('is empty with no events', async () => {
    expect(await list()).toEqual([]);
  });

  it('gives exactly the public fields, in Israel time, and nothing of the unused columns', async () => {
    const id = await seedEvent(1, {
      ...span('2027-01-20T16:00:00Z', '2027-01-20T17:30:00Z'),
      schoolId: schoolA,
      place: 'אולם לבדיקה',
      description: 'תיאור לבדיקה',
      contact: 'SECRET-CONTACT-050-0000000',
      representative: 'confirmed',
      status: 'changed',
    });
    const result = await list();
    expect(result).toEqual([
      {
        id,
        title: 'אירוע 1',
        date: '2027-01-20',
        startTime: '18:00',
        place: 'אולם לבדיקה',
        description: 'תיאור לבדיקה',
        status: 'changed',
        past: false,
      },
    ]);
    expect(JSON.stringify(result)).not.toContain('SECRET-CONTACT');
  });

  it('lists events without a type next to those with one', async () => {
    const typed = await seedEvent(1);
    const untyped = await seedEvent(2, { typeId: null, startsAt: at('2027-01-21T16:00:00Z') });
    expect(await list()).toMatchObject([{ id: typed }, { id: untyped, title: 'אירוע 2', date: '2027-01-21' }]);
  });

  it('shows summer time, the Israel date after midnight, and nulls for what is missing', async () => {
    const summer = await seedEvent(1, { typeId: null, startsAt: at('2027-06-15T15:00:00Z') });
    const night = await seedEvent(2, { typeId: null, startsAt: at('2027-01-31T22:30:00Z') });
    expect(await byId(summer)).toMatchObject({ date: '2027-06-15', startTime: '18:00', place: null, description: null });
    expect(await byId(night)).toMatchObject({ date: '2027-02-01', startTime: '00:30' });
  });

  it('orders by start, then id', async () => {
    const later = await seedEvent(1, { startsAt: at('2027-02-01T16:00:00Z') });
    const tiedSecond = await seedEvent(3, { typeId: null });
    const tiedFirst = await seedEvent(2);
    const earliest = await seedEvent(4, { typeId: null, startsAt: at('2026-10-01T16:00:00Z') });
    expect((await list()).map((entry) => entry.id)).toEqual([earliest, tiedFirst, tiedSecond, later]);
  });

  it("shows only the municipality's events of its current year", async () => {
    const own = await seedEvent(1);
    const ownUntyped = await seedEvent(4, { typeId: null });
    await seedEvent(2, { typeId: null, academicYearId: pastA });
    const foreign = await seedEvent(3, { municipalityId: cityB, academicYearId: currentB, typeId: foreignType });
    const foreignUntyped = await seedEvent(5, { municipalityId: cityB, academicYearId: currentB, typeId: null });
    expect((await list()).map((entry) => entry.id)).toEqual([own, ownUntyped]);
    expect((await list(NOW, cityB)).map((entry) => entry.id)).toEqual([foreign, foreignUntyped]);
  });

  it('shows nothing without a current year', async () => {
    await seedEvent(1);
    await db.update(academicYear).set({ isCurrent: false });
    expect(await list()).toEqual([]);
  });

  it('keeps cancelled events, and old events of an archived type or school', async () => {
    const cancelled = await seedEvent(1, { status: 'cancelled' });
    const hosted = await seedEvent(2, { typeId: openDays, schoolId: schoolA });
    await db.update(eventType).set({ status: 'archived' });
    await db.update(school).set({ status: 'archived' });
    expect((await list()).map((entry) => entry.id)).toEqual([cancelled, hosted]);
    expect((await byId(cancelled)).status).toBe('cancelled');
  });

  // NOW is 12:00 on 10 January in Israel. An event is past once its day there is over: an old end time says nothing.
  it('calls an event past only when its Israel day is before today', async () => {
    const cases: [string, string, string | null, boolean][] = [
      ['yesterday 23:59', '2027-01-09T21:59:00Z', null, true],
      ['yesterday, with an old end that is still ahead', '2027-01-09T16:00:00Z', '2027-01-11T16:00:00Z', true],
      ['today 00:00 (yesterday in UTC)', '2027-01-09T22:00:00Z', null, false],
      ['earlier today, with an old end already over', '2027-01-10T08:00:00Z', '2027-01-10T09:00:00Z', false],
      ['started this morning', '2027-01-10T06:00:00Z', null, false],
      ['later today', '2027-01-10T10:01:00Z', null, false],
      ['tomorrow', '2027-01-11T06:00:00Z', null, false],
    ];
    for (const [index, [, start, end]] of cases.entries()) await seedEvent(index, { typeId: null, ...span(start, end) });
    for (const [index, [label, , , past]] of cases.entries()) expect((await byId(uuid(index))).past, label).toBe(past);
  });

  it.each([
    ['winter', '2027-01-10T16:00:00Z', '2027-01-10T21:59:00Z', '2027-01-10T22:00:00Z'],
    ['summer', '2027-06-15T15:00:00Z', '2027-06-15T20:59:00Z', '2027-06-15T21:00:00Z'],
    ['the day the clocks go forward', '2027-03-26T09:00:00Z', '2027-03-26T20:59:00Z', '2027-03-26T21:00:00Z'],
    ['the day the clocks go back', '2027-10-31T09:00:00Z', '2027-10-31T21:59:00Z', '2027-10-31T22:00:00Z'],
  ])('turns an event past at Israel midnight, in %s', async (_season, start, before, midnight) => {
    await db.update(academicYear).set({ endsOn: '2027-12-31' }).where(eq(academicYear.id, currentA));
    const id = await seedEvent(1, { typeId: null, startsAt: at(start) });
    expect((await byId(id, at(before))).past).toBe(false);
    expect((await byId(id, at(midnight))).past).toBe(true);
  });
});
