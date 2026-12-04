import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { academicYear, event, eventType, municipality, protocol, storedFile } from '@/db/schema';
import { nameKey } from '@/lib/name-key';
import { listPublicEvents } from '@/server/events';
import { getTestDb, resetDb } from '@/test/db';
import { getPublicProtocol, listPublicProtocols } from './protocols';

const db = getTestDb();

// Synthetic data only.
const cityA = '73000000-0000-4000-8000-000000000001';
const cityB = '73000000-0000-4000-8000-000000000002';
const currentA = '73000000-0000-4000-8000-000000000011';
const pastA = '73000000-0000-4000-8000-000000000012';
const currentB = '73000000-0000-4000-8000-000000000013';
const meetings = '73000000-0000-4000-8000-000000000041';
const foreignType = '73000000-0000-4000-8000-000000000043';
const UNKNOWN = '73000000-0000-4000-8000-0000000000ff';
const BAD_IDS = ['', 'not-a-uuid', '1', "' OR '1'='1", UNKNOWN, `${UNKNOWN}-extra`, 'abc\u0000'];
const SECRET = 'SECRET-HIDDEN-BODY';
const NOW = new Date('2026-12-03T10:00:00Z');
const uuid = (n: number) => `73000000-0000-4000-8000-${String(100 + n).padStart(12, '0')}`;

beforeEach(async () => {
  await resetDb(db);
  await db.insert(municipality).values([
    { id: cityA, slug: 'public-protocols-a', name: 'עיר א' },
    { id: cityB, slug: 'public-protocols-b', name: 'עיר ב' },
  ]);
  const dates = { startsOn: '2026-09-01', endsOn: '2027-08-31' };
  await db.insert(academicYear).values([
    { id: currentA, municipalityId: cityA, label: 'שנה נוכחית', ...dates, isCurrent: true },
    { id: pastA, municipalityId: cityA, label: 'שנה קודמת', startsOn: '2025-09-01', endsOn: '2026-08-31' },
    { id: currentB, municipalityId: cityB, label: 'שנה נוכחית', ...dates, isCurrent: true },
  ]);
  await db.insert(eventType).values([
    { id: meetings, municipalityId: cityA, name: 'ישיבות לבדיקה', nameKey: nameKey('ישיבות לבדיקה'), requiresProtocol: true },
    { id: foreignType, municipalityId: cityB, name: 'סוג של עיר ב', nameKey: nameKey('סוג של עיר ב'), requiresProtocol: true },
  ]);
});

async function seedEvent(n: number, values: Partial<typeof event.$inferInsert> = {}): Promise<string> {
  const id = uuid(n);
  await db.insert(event).values({
    id,
    municipalityId: cityA,
    academicYearId: currentA,
    typeId: meetings,
    title: `ישיבה ${n}`,
    startsAt: new Date('2026-11-10T16:00:00Z'),
    ...values,
  });
  return id;
}

async function seedProtocol(eventId: string, values: Partial<typeof protocol.$inferInsert> = {}): Promise<string> {
  const [row] = await db
    .insert(protocol)
    .values({ municipalityId: cityA, eventId, body: 'תוכן לבדיקה', visible: true, ...values })
    .returning({ id: protocol.id });
  if (!row) throw new Error('protocol insert returned no row');
  return row.id;
}

async function seedFile(municipalityId = cityA): Promise<string> {
  const [row] = await db
    .insert(storedFile)
    .values({
      municipalityId,
      storageKey: `test/${crypto.randomUUID()}`,
      originalName: 'פרוטוקול לבדיקה.pdf',
      contentType: 'application/pdf',
      size: 1234,
      sha256: 'a'.repeat(64),
    })
    .returning({ id: storedFile.id });
  if (!row) throw new Error('file insert returned no row');
  return row.id;
}

describe('the schema', () => {
  it('hides a protocol by default, active, at version 1', async () => {
    const eventId = await seedEvent(1);
    await db.insert(protocol).values({ municipalityId: cityA, eventId, body: 'תוכן' });
    const [row] = await db.select().from(protocol);
    expect(row).toMatchObject({ visible: false, status: 'active', version: 1, fileId: null });
  });

  it('asks no protocol of a type by default', async () => {
    await db.insert(eventType).values({ municipalityId: cityA, name: 'אחר', nameKey: 'אחר' });
    const [row] = await db.select().from(eventType).where(eq(eventType.nameKey, 'אחר'));
    expect(row?.requiresProtocol).toBe(false);
  });

  it('allows one protocol per event, with a body or a file, in its own municipality', async () => {
    const eventId = await seedEvent(1);
    await expect(db.insert(protocol).values({ municipalityId: cityA, eventId })).rejects.toThrow();
    await expect(db.insert(protocol).values({ municipalityId: cityB, eventId, body: 'זר' })).rejects.toThrow();
    const foreignFile = await seedFile(cityB);
    await expect(db.insert(protocol).values({ municipalityId: cityA, eventId, fileId: foreignFile })).rejects.toThrow();
    await seedProtocol(eventId);
    await expect(seedProtocol(eventId)).rejects.toThrow();
  });
});

describe('what visitors see', () => {
  it('lists visible active protocols of the current and past years, newest meeting first', async () => {
    const older = await seedEvent(1, { academicYearId: pastA, startsAt: new Date('2026-03-10T16:00:00Z') });
    // 23:30 UTC is already the next day in Israel.
    const newer = await seedEvent(2, { startsAt: new Date('2026-11-10T23:30:00Z') });
    const fileId = await seedFile();
    const olderId = await seedProtocol(older);
    const newerId = await seedProtocol(newer, { body: null, fileId });
    expect(await listPublicProtocols(db, cityA)).toEqual([
      { id: newerId, eventId: newer, title: 'ישיבה 2', date: '2026-11-11', hasFile: true },
      { id: olderId, eventId: older, title: 'ישיבה 1', date: '2026-03-10', hasFile: false },
    ]);
  });

  it('gives the protocol of an event without a type, in the list and by its address', async () => {
    const eventId = await seedEvent(1, { typeId: null });
    const id = await seedProtocol(eventId, { body: 'תוכן של אירוע ללא סוג' });
    const item = { id, eventId, title: 'ישיבה 1', date: '2026-11-10', hasFile: false };
    expect(await listPublicProtocols(db, cityA)).toEqual([item]);
    expect(await getPublicProtocol(db, cityA, id)).toEqual({ ...item, body: 'תוכן של אירוע ללא סוג', file: null });
  });

  it.each<[string, Partial<typeof protocol.$inferInsert>]>([
    ['a hidden protocol', { visible: false }],
    ['an archived protocol', { status: 'archived' }],
  ])('never gives %s of an event without a type', async (_case, values) => {
    const eventId = await seedEvent(1, { typeId: null });
    const id = await seedProtocol(eventId, { body: SECRET, ...values });
    expect(await listPublicProtocols(db, cityA)).toEqual([]);
    expect(await getPublicProtocol(db, cityA, id)).toBeNull();
    expect(await getPublicProtocol(db, cityA, eventId)).toBeNull();
  });

  it("keeps another municipality's untyped event's protocol to that municipality", async () => {
    const eventId = await seedEvent(1, { municipalityId: cityB, academicYearId: currentB, typeId: null });
    const id = await seedProtocol(eventId, { municipalityId: cityB });
    expect(await listPublicProtocols(db, cityA)).toEqual([]);
    expect(await getPublicProtocol(db, cityA, id)).toBeNull();
    expect(await getPublicProtocol(db, cityB, id)).toMatchObject({ id, eventId });
  });

  it('gives one protocol with its body, line breaks kept, and its file', async () => {
    const eventId = await seedEvent(1);
    const fileId = await seedFile();
    const id = await seedProtocol(eventId, { body: 'שורה א\n\nשורה ב', fileId });
    const found = await getPublicProtocol(db, cityA, id);
    expect(found).toMatchObject({
      id,
      title: 'ישיבה 1',
      date: '2026-11-10',
      body: 'שורה א\n\nשורה ב',
      file: { id: fileId, name: 'פרוטוקול לבדיקה.pdf', contentType: 'application/pdf', size: 1234 },
    });
    // The storage key and hash are not for visitors.
    expect(JSON.stringify(found)).not.toContain('test/');
    expect(JSON.stringify(found)).not.toContain('a'.repeat(64));
  });

  it.each<[string, Partial<typeof protocol.$inferInsert>]>([
    ['a hidden protocol', { visible: false }],
    ['an archived protocol', { status: 'archived' }],
    ['an archived hidden protocol', { visible: false, status: 'archived' }],
  ])('never gives %s, in the list or by its address', async (_case, values) => {
    const eventId = await seedEvent(1);
    const id = await seedProtocol(eventId, { body: SECRET, fileId: await seedFile(), ...values });
    expect(await listPublicProtocols(db, cityA)).toEqual([]);
    expect(await getPublicProtocol(db, cityA, id)).toBeNull();
    // Nor by the event's id.
    expect(await getPublicProtocol(db, cityA, eventId)).toBeNull();
  });

  it("leaves the event public and says nothing there about a hidden protocol", async () => {
    const eventId = await seedEvent(1);
    const before = await listPublicEvents(db, cityA, NOW);
    expect(before).toHaveLength(1);
    await seedProtocol(eventId, { visible: false, body: SECRET });
    const after = await listPublicEvents(db, cityA, NOW);
    expect(after).toEqual(before);
    expect(JSON.stringify(after)).not.toContain(SECRET);
  });

  it("never gives another municipality's protocol, and answers null for malformed ids", async () => {
    const eventId = await seedEvent(1, { municipalityId: cityB, academicYearId: currentB, typeId: foreignType });
    const id = await seedProtocol(eventId, { municipalityId: cityB });
    expect(await listPublicProtocols(db, cityA)).toEqual([]);
    expect(await getPublicProtocol(db, cityA, id)).toBeNull();
    for (const bad of BAD_IDS) expect(await getPublicProtocol(db, cityA, bad)).toBeNull();
    expect(await listPublicProtocols(db, cityB)).toHaveLength(1);
  });
});
