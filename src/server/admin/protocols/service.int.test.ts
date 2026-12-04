import { asc, eq, sql } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  academicYear,
  auditLog,
  event,
  eventType,
  municipality,
  protocol,
  protocolRevision,
  storedFile,
} from '@/db/schema';
import { nameKey } from '@/lib/name-key';
import { listPublicEvents } from '@/server/events';
import { getPublicProtocol, listPublicProtocols } from '@/server/protocols';
import { getTestDb, resetDb } from '@/test/db';
import { getMeeting, listMeetings, saveProtocol, setProtocolArchived } from './service';

const db = getTestDb();

// Synthetic data only.
const cityA = '74000000-0000-4000-8000-000000000001';
const cityB = '74000000-0000-4000-8000-000000000002';
const currentA = '74000000-0000-4000-8000-000000000011';
const pastA = '74000000-0000-4000-8000-000000000012';
const currentB = '74000000-0000-4000-8000-000000000013';
const meetings = '74000000-0000-4000-8000-000000000041';
const openDays = '74000000-0000-4000-8000-000000000042';
const foreignType = '74000000-0000-4000-8000-000000000043';
const held = '74000000-0000-4000-8000-000000000051';
const coming = '74000000-0000-4000-8000-000000000052';
const cancelled = '74000000-0000-4000-8000-000000000053';
const openDay = '74000000-0000-4000-8000-000000000054';
const lastYear = '74000000-0000-4000-8000-000000000055';
const foreign = '74000000-0000-4000-8000-000000000056';
const UNKNOWN = '74000000-0000-4000-8000-0000000000ff';
const BAD_IDS = ['', 'not-a-uuid', '1', "' OR '1'='1", UNKNOWN, `${UNKNOWN}-extra`, 'abc\u0000'];
const NOW = new Date('2026-12-03T10:00:00Z');
const BODY = 'SECRET-BODY-ONE';
const NEXT = 'SECRET-BODY-TWO';

beforeEach(async () => {
  await resetDb(db);
  await db.insert(municipality).values([
    { id: cityA, slug: 'admin-protocols-a', name: 'עיר א' },
    { id: cityB, slug: 'admin-protocols-b', name: 'עיר ב' },
  ]);
  const dates = { startsOn: '2026-09-01', endsOn: '2027-08-31' };
  await db.insert(academicYear).values([
    { id: currentA, municipalityId: cityA, label: 'שנה נוכחית', ...dates, isCurrent: true },
    { id: pastA, municipalityId: cityA, label: 'שנה קודמת', startsOn: '2025-09-01', endsOn: '2026-08-31' },
    { id: currentB, municipalityId: cityB, label: 'שנה נוכחית', ...dates, isCurrent: true },
  ]);
  // No type is marked in any way: every event may have a protocol, whatever its type (D-039).
  const type = (id: string, municipalityId: string, name: string) => ({
    id,
    municipalityId,
    name,
    nameKey: nameKey(name),
  });
  await db.insert(eventType).values([
    type(meetings, cityA, 'ישיבות לבדיקה'),
    type(openDays, cityA, 'ימים פתוחים לבדיקה'),
    type(foreignType, cityB, 'סוג של עיר ב'),
  ]);
  const at = (id: string, startsAt: string, values: Partial<typeof event.$inferInsert> = {}) => ({
    id,
    municipalityId: cityA,
    academicYearId: currentA,
    typeId: meetings,
    title: `אירוע ${id.slice(-2)}`,
    startsAt: new Date(startsAt),
    ...values,
  });
  await db.insert(event).values([
    at(held, '2026-11-10T16:00:00Z'),
    at(coming, '2027-01-10T16:00:00Z'),
    at(cancelled, '2026-11-12T16:00:00Z', { status: 'cancelled' }),
    at(openDay, '2026-11-14T16:00:00Z', { typeId: openDays }),
    at(lastYear, '2026-03-10T16:00:00Z', { academicYearId: pastA }),
    at(foreign, '2026-11-10T16:00:00Z', { municipalityId: cityB, academicYearId: currentB, typeId: foreignType }),
  ]);
});

const protocols = () => db.select().from(protocol).orderBy(asc(protocol.id));
const revisions = () => db.select().from(protocolRevision).orderBy(asc(protocolRevision.revision));
const audits = () => db.select().from(auditLog).orderBy(asc(auditLog.createdAt), asc(auditLog.id));

/** Equal snapshots mean nothing changed. */
async function snapshot() {
  return { protocols: await protocols(), revisions: await revisions(), audits: await audits() };
}

async function row(eventId = held) {
  const [found] = await db.select().from(protocol).where(eq(protocol.eventId, eventId));
  if (!found) throw new Error(`No protocol for ${eventId}`);
  return found;
}

async function seedFile(municipalityId = cityA): Promise<string> {
  const [created] = await db
    .insert(storedFile)
    .values({
      municipalityId,
      storageKey: `test/${crypto.randomUUID()}`,
      originalName: 'קובץ לבדיקה.pdf',
      contentType: 'application/pdf',
      size: 10,
      sha256: 'b'.repeat(64),
    })
    .returning({ id: storedFile.id });
  if (!created) throw new Error('file insert returned no row');
  return created.id;
}

type Input = Parameters<typeof saveProtocol>[3];
const save = (input: Partial<Input>, version: number | null, eventId = held, city = cityA) =>
  saveProtocol(db, city, eventId, { body: BODY, visible: false, ...input }, version);
const changed = { ok: true, changed: true };
const unchanged = { ok: true, changed: false };
const refused = { ok: false };
const conflict = { ok: false, reason: 'conflict' };
const notFound = { ok: false, reason: 'not_found' };

async function expectNoBodyInAudit() {
  expect(JSON.stringify(await audits())).not.toContain('SECRET-');
}

describe('saveProtocol: create', () => {
  it('creates version 1, hidden, with a revision and an audit row without the text', async () => {
    expect(await save({}, null)).toMatchObject(changed);
    const created = await row();
    expect(created).toMatchObject({
      municipalityId: cityA,
      body: BODY,
      fileId: null,
      visible: false,
      status: 'active',
      version: 1,
    });
    expect(await revisions()).toMatchObject([
      { protocolId: created.id, revision: 1, body: BODY, fileId: null, visible: false, status: 'active' },
    ]);
    const log = await audits();
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ municipalityId: cityA, actor: 'admin', targetType: 'protocol', targetId: created.id });
    await expectNoBodyInAudit();
    expect(await listPublicProtocols(db, cityA)).toEqual([]);
    expect(await getPublicProtocol(db, cityA, created.id)).toBeNull();
  });

  it('publishes only when chosen', async () => {
    expect(await save({ visible: true }, null)).toMatchObject(changed);
    const { id } = await row();
    expect(await getPublicProtocol(db, cityA, id)).toMatchObject({ body: BODY, file: null });
  });

  it('cleans the text and keeps its line breaks', async () => {
    await save({ body: '  שורה‏ ראשונה\u0000\r\n\r\nשורה שנייה​  ' }, null);
    expect((await row()).body).toBe('שורה ראשונה\n\nשורה שנייה');
  });

  it('accepts a file alone, storing no body', async () => {
    const fileId = await seedFile();
    expect(await save({ body: '  ', fileId }, null)).toMatchObject(changed);
    expect(await row()).toMatchObject({ body: null, fileId });
    expect(await revisions()).toMatchObject([{ body: null, fileId }]);
  });

  it.each<[string, string]>([
    ['neither text nor file', '‏​  '],
    ['a text that is too long', 'א'.repeat(50_001)],
  ])('refuses %s and writes nothing', async (_case, body) => {
    const before = await snapshot();
    expect(await save({ body }, null)).toMatchObject({ ok: false, reason: 'invalid' });
    expect(await snapshot()).toEqual(before);
  });

  it('accepts a text of exactly the limit', async () => {
    expect(await save({ body: 'א'.repeat(50_000) }, null)).toMatchObject(changed);
  });

  it("refuses another municipality's, an unknown or a malformed file", async () => {
    const before = await snapshot();
    for (const fileId of [await seedFile(cityB), UNKNOWN, 'not-a-uuid']) {
      expect(await save({ fileId }, null)).toMatchObject(refused);
    }
    expect(await snapshot()).toEqual(before);
  });

  it('refuses a cancelled event', async () => {
    const before = await snapshot();
    expect(await save({}, null, cancelled)).toMatchObject(refused);
    expect(await snapshot()).toEqual(before);
  });

  it("refuses another municipality's event and bad ids", async () => {
    const before = await snapshot();
    for (const eventId of [foreign, ...BAD_IDS]) {
      expect(await save({}, null, eventId), eventId).toMatchObject(notFound);
    }
    expect(await snapshot()).toEqual(before);
  });

  it("refuses to give this municipality's events a protocol from another one, whatever their type", async () => {
    const before = await snapshot();
    for (const eventId of [held, openDay, coming, lastYear]) {
      expect(await save({ visible: true }, null, eventId, cityB), eventId).toMatchObject(notFound);
    }
    expect(await snapshot()).toEqual(before);
  });

  it.each<[string, string]>([
    ['a past event of one type', held],
    ['a past event of another type', openDay],
    ['a coming event', coming],
    ["an earlier year's event", lastYear],
  ])('gives %s a protocol, hidden from the public until chosen', async (_case, eventId) => {
    expect(await save({ visible: undefined }, null, eventId)).toMatchObject(changed);
    const created = await row(eventId);
    expect(created).toMatchObject({ municipalityId: cityA, visible: false, status: 'active', version: 1 });
    expect(await listPublicProtocols(db, cityA)).toEqual([]);
    expect(await getPublicProtocol(db, cityA, created.id)).toBeNull();
    expect(await getPublicProtocol(db, cityA, eventId)).toBeNull();

    expect(await save({ visible: true }, 1, eventId)).toMatchObject(changed);
    expect(await getPublicProtocol(db, cityA, created.id)).toMatchObject({ eventId, body: BODY });
    expect((await listPublicProtocols(db, cityA)).map((entry) => entry.id)).toEqual([created.id]);
    // Published in its own municipality only.
    expect(await listPublicProtocols(db, cityB)).toEqual([]);
    expect(await getPublicProtocol(db, cityB, created.id)).toBeNull();

    expect(await save({ visible: false }, 2, eventId)).toMatchObject(changed);
    expect(await listPublicProtocols(db, cityA)).toEqual([]);
    expect(await getPublicProtocol(db, cityA, created.id)).toBeNull();
  });

  it('gives an event of an archived type a protocol', async () => {
    await db.update(eventType).set({ status: 'archived' }).where(eq(eventType.id, openDays));
    expect(await save({}, null, openDay)).toMatchObject(changed);
  });

  it('creates one protocol when sent many times at once', async () => {
    const results = await Promise.all(Array.from({ length: 6 }, (_, n) => save({ body: `${BODY} ${n}` }, null)));
    expect(results.filter((result) => result.ok && result.changed)).toHaveLength(1);
    expect(await protocols()).toHaveLength(1);
    expect(await revisions()).toHaveLength(1);
    expect(await audits()).toHaveLength(1);
  });
});

describe('saveProtocol: update', () => {
  beforeEach(async () => {
    expect(await save({}, null)).toMatchObject(changed);
  });

  it('keeps every version as a revision and records only that the body changed', async () => {
    expect(await save({ body: NEXT }, 1)).toMatchObject(changed);
    expect(await row()).toMatchObject({ body: NEXT, version: 2 });
    expect(await revisions()).toMatchObject([
      { revision: 1, body: BODY },
      { revision: 2, body: NEXT },
    ]);
    const log = await audits();
    expect(log).toHaveLength(2);
    const update = log.find((entry) => (entry.after as Record<string, unknown>).bodyChanged === true && entry.before !== null);
    expect(update).toMatchObject({ targetType: 'protocol', targetId: (await row()).id });
    await expectNoBodyInAudit();
  });

  it('records a change of visibility as a revision, both ways', async () => {
    expect(await save({ visible: true }, 1)).toMatchObject(changed);
    const { id } = await row();
    expect(await getPublicProtocol(db, cityA, id)).not.toBeNull();
    expect(await save({ visible: false }, 2)).toMatchObject(changed);
    expect(await getPublicProtocol(db, cityA, id)).toBeNull();
    expect(await listPublicProtocols(db, cityA)).toEqual([]);
    expect((await revisions()).map((entry) => entry.visible)).toEqual([false, true, false]);
    expect(await audits()).toHaveLength(3);
    await expectNoBodyInAudit();
  });

  it('writes nothing when nothing changed, also after cleaning', async () => {
    const before = await snapshot();
    expect(await save({}, 1)).toMatchObject(unchanged);
    expect(await save({ body: ` ‏${BODY}  ` }, 1)).toMatchObject(unchanged);
    expect(await snapshot()).toEqual(before);
  });

  it('keeps the file when none is sent, and a replaced file stays in the history', async () => {
    const first = await seedFile();
    const second = await seedFile();
    await save({ fileId: first }, 1);
    await save({ body: NEXT }, 2);
    expect((await row()).fileId).toBe(first);
    await save({ body: NEXT, fileId: second }, 3);
    expect((await row()).fileId).toBe(second);
    expect((await revisions()).map((entry) => entry.fileId)).toEqual([null, first, first, second]);
    expect(await db.select().from(storedFile)).toHaveLength(2);
  });

  it('refuses a stale version, and a second create, as a conflict', async () => {
    await save({ body: NEXT }, 1);
    const before = await snapshot();
    for (const version of [1, null, 3, 0]) {
      expect(await save({ body: 'SECRET-BODY-STALE', visible: true }, version), String(version)).toMatchObject(conflict);
    }
    expect(await snapshot()).toEqual(before);
  });

  it('writes one of many changes made from the same version', async () => {
    const results = await Promise.all(Array.from({ length: 6 }, (_, n) => save({ body: `${NEXT} ${n}` }, 1)));
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    for (const result of results.filter((entry) => !entry.ok)) expect(result).toMatchObject(conflict);
    expect((await row()).version).toBe(2);
    expect(await revisions()).toHaveLength(2);
    expect(await audits()).toHaveLength(2);
  });

  it('refuses a change once the event is cancelled', async () => {
    await db.update(event).set({ status: 'cancelled' }).where(eq(event.id, held));
    const before = await snapshot();
    expect(await save({ body: NEXT, visible: true }, 1)).toMatchObject(refused);
    expect(await snapshot()).toEqual(before);
  });

  it("cannot be changed or archived from another municipality", async () => {
    const before = await snapshot();
    expect(await save({ body: NEXT, visible: true }, 1, held, cityB)).toMatchObject(notFound);
    expect(await setProtocolArchived(db, cityB, held, true)).toMatchObject(notFound);
    expect(await snapshot()).toEqual(before);
  });

  it('leaves the public event as it was', async () => {
    const events = await listPublicEvents(db, cityA, NOW);
    await save({ body: NEXT }, 1);
    expect(await listPublicEvents(db, cityA, NOW)).toEqual(events);
  });
});

describe('setProtocolArchived', () => {
  beforeEach(async () => {
    await save({ visible: true }, null);
  });

  const archive = (archived: boolean) => setProtocolArchived(db, cityA, held, archived);

  it('hides from visitors and restores, deleting nothing, once each', async () => {
    const { id } = await row();
    expect(await archive(true)).toMatchObject(changed);
    expect(await row()).toMatchObject({ status: 'archived', body: BODY });
    expect(await getPublicProtocol(db, cityA, id)).toBeNull();
    expect(await listPublicProtocols(db, cityA)).toEqual([]);
    expect(await archive(true)).toMatchObject(unchanged);
    expect(await revisions()).toHaveLength(2);
    expect(await audits()).toHaveLength(2);

    expect(await archive(false)).toMatchObject(changed);
    expect(await row()).toMatchObject({ status: 'active', visible: true });
    expect(await getPublicProtocol(db, cityA, id)).not.toBeNull();
    expect(await archive(false)).toMatchObject(unchanged);
    expect((await revisions()).map((entry) => entry.status)).toEqual(['active', 'archived', 'active']);
    const log = await audits();
    expect(log).toHaveLength(3);
    for (const entry of log) expect(entry).toMatchObject({ targetType: 'protocol', targetId: id });
    await expectNoBodyInAudit();
  });

  it('makes a form opened before it stale', async () => {
    await archive(true);
    const before = await snapshot();
    expect(await save({ body: NEXT, visible: true }, 1)).toMatchObject(refused);
    expect(await snapshot()).toEqual(before);
  });

  it('answers not_found for bad ids and for an event without a protocol', async () => {
    const before = await snapshot();
    for (const id of [coming, openDay, foreign, ...BAD_IDS]) {
      expect(await setProtocolArchived(db, cityA, id, true), id).toMatchObject(notFound);
    }
    expect(await snapshot()).toEqual(before);
  });
});

describe('listMeetings', () => {
  const list = () => listMeetings(db, cityA, NOW);
  /** The entry for an event, whichever of the two names its id goes by. */
  async function meeting(eventId: string) {
    const entries = (await list()) as unknown as { id?: string; eventId?: string; missing: boolean }[];
    return entries.find((entry) => (entry.eventId ?? entry.id) === eventId);
  }

  const listed = async (city = cityA) => (await listMeetings(db, city, NOW)).map((entry) => entry.eventId).sort();

  it("lists this municipality's events of the current year, whatever their type, and an earlier one still missing its protocol", async () => {
    expect(await listed()).toEqual([held, coming, cancelled, openDay, lastYear].sort());
    expect(await listed(cityB)).toEqual([foreign]);
  });

  it('flags every past event without a protocol, not a coming or a cancelled one', async () => {
    expect((await meeting(held))?.missing).toBe(true);
    expect((await meeting(openDay))?.missing).toBe(true);
    expect((await meeting(lastYear))?.missing).toBe(true);
    expect((await meeting(coming))?.missing).toBe(false);
    expect((await meeting(cancelled))?.missing).toBe(false);
  });

  it('counts a hidden protocol, and flags again once it is archived', async () => {
    await save({}, null);
    expect((await meeting(held))?.missing).toBe(false);
    await setProtocolArchived(db, cityA, held, true);
    expect((await meeting(held))?.missing).toBe(true);
    await setProtocolArchived(db, cityA, held, false);
    expect((await meeting(held))?.missing).toBe(false);
  });

  // Ruling 3 does not say; settled so that no event with or without its protocol drops out of the admin's reach.
  it('without a current year still lists the events that lack a protocol, not a coming or a cancelled one', async () => {
    await db.update(academicYear).set({ isCurrent: false }).where(eq(academicYear.id, currentA));
    expect(await listed()).toEqual([held, openDay, lastYear].sort());
  });

  it('keeps an event of another year that has a protocol, though it is not past', async () => {
    await save({}, null, coming);
    await db.update(academicYear).set({ isCurrent: false }).where(eq(academicYear.id, currentA));
    expect(await listed()).toContain(coming);
  });
});

describe('getMeeting', () => {
  const get = (eventId: string, city = cityA) => getMeeting(db, city, eventId, NOW);

  it('gives any event of the municipality, with or without a protocol', async () => {
    for (const [eventId, past, missing] of [
      [held, true, true],
      [openDay, true, true],
      [lastYear, true, true],
      [coming, false, false],
    ] as const) {
      expect(await get(eventId), eventId).toMatchObject({ eventId, past, missing, cancelled: false, protocol: null });
    }
    expect(await get(cancelled)).toMatchObject({ cancelled: true, missing: false, protocol: null });
  });

  it("gives the protocol's state and text", async () => {
    await save({}, null, openDay);
    expect(await get(openDay)).toMatchObject({
      missing: false,
      body: BODY,
      protocol: { visible: false, archived: false, version: 1 },
    });
  });

  it("never gives another municipality's event or its protocol, and answers null for bad ids", async () => {
    await save({}, null, openDay);
    for (const eventId of [held, openDay, coming, lastYear]) expect(await get(eventId, cityB), eventId).toBeNull();
    for (const eventId of [foreign, ...BAD_IDS]) expect(await get(eventId), eventId).toBeNull();
  });
});

describe('events without a type (D-040)', () => {
  const untyped = '74000000-0000-4000-8000-000000000061';
  const foreignUntyped = '74000000-0000-4000-8000-000000000062';

  beforeEach(async () => {
    const values = { typeId: null, startsAt: new Date('2026-11-20T16:00:00Z') };
    await db.insert(event).values([
      { id: untyped, municipalityId: cityA, academicYearId: currentA, title: 'אירוע ללא סוג', ...values },
      { id: foreignUntyped, municipalityId: cityB, academicYearId: currentB, title: 'זר ללא סוג', ...values },
    ]);
  });

  it('are listed and read for the admin, with no type name', async () => {
    const expected = {
      eventId: untyped,
      title: 'אירוע ללא סוג',
      yearLabel: 'שנה נוכחית',
      date: '2026-11-20',
      startTime: '18:00',
      past: true,
      cancelled: false,
      protocol: null,
      missing: true,
    };
    const entries = await listMeetings(db, cityA, NOW);
    expect(entries.find((entry) => entry.eventId === untyped)).toEqual(expected);
    expect(await getMeeting(db, cityA, untyped, NOW)).toEqual({ ...expected, body: null, file: null });
    for (const entry of entries) expect(entry).not.toHaveProperty('typeName');
  });

  it('get a protocol, hidden until chosen, then public in their own municipality only', async () => {
    expect(await save({}, null, untyped)).toMatchObject(changed);
    const { id } = await row(untyped);
    expect(await listPublicProtocols(db, cityA)).toEqual([]);
    expect(await getPublicProtocol(db, cityA, id)).toBeNull();

    expect(await save({ visible: true }, 1, untyped)).toMatchObject(changed);
    expect((await listPublicProtocols(db, cityA)).map((entry) => entry.id)).toEqual([id]);
    expect(await getPublicProtocol(db, cityA, id)).toMatchObject({ eventId: untyped, body: BODY });
    expect(await listPublicProtocols(db, cityB)).toEqual([]);
    expect(await getPublicProtocol(db, cityB, id)).toBeNull();
    await expectNoBodyInAudit();

    expect(await setProtocolArchived(db, cityA, untyped, true)).toMatchObject(changed);
    expect(await getPublicProtocol(db, cityA, id)).toBeNull();
  });

  it('of another municipality can be neither read, saved nor archived', async () => {
    expect(await save({ visible: true }, null, foreignUntyped, cityB)).toMatchObject(changed);
    const before = await snapshot();
    expect((await listMeetings(db, cityA, NOW)).map((entry) => entry.eventId)).not.toContain(foreignUntyped);
    expect(await getMeeting(db, cityA, foreignUntyped, NOW)).toBeNull();
    expect(await save({ body: NEXT }, 1, foreignUntyped)).toMatchObject(notFound);
    expect(await setProtocolArchived(db, cityA, foreignUntyped, true)).toMatchObject(notFound);
    expect(await snapshot()).toEqual(before);
  });
});

describe('the change, its revision and its audit row are one transaction', () => {
  async function dropBlocker(): Promise<void> {
    await db.execute(sql`DROP TRIGGER IF EXISTS test_block_audit ON audit_log`);
    await db.execute(sql`DROP FUNCTION IF EXISTS test_block_audit()`);
  }

  afterAll(dropBlocker);

  it.each<[string, boolean, () => Promise<unknown>]>([
    ['create', false, () => save({}, null)],
    ['update', true, () => save({ body: NEXT, visible: true }, 1)],
    ['archive', true, () => setProtocolArchived(db, cityA, held, true)],
  ])('%s writes nothing when the audit row cannot be written', async (_name, existing, write) => {
    if (existing) await save({}, null);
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
      await expect(write()).rejects.toThrow();
    } finally {
      await dropBlocker();
    }
    expect(await snapshot()).toEqual(before);
  });
});
