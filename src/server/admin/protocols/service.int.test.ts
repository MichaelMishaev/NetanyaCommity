import { asc, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { auditLog, municipality, protocol, protocolRevision, storedFile } from '@/db/schema';
import { getPublicProtocol, listPublicProtocols } from '@/server/protocols';
import { getTestDb, resetDb } from '@/test/db';
import { getProtocol, listProtocols, refuseProtocolSave, saveProtocol, setProtocolArchived } from './service';

// Protocols stand on their own (D-052): a title, a day, text and/or a file. Synthetic data only.
vi.mock('server-only', () => ({}));

const db = getTestDb();
const cityA = '75000000-0000-4000-8000-000000000001';
const cityB = '75000000-0000-4000-8000-000000000002';
const UNKNOWN = '75000000-0000-4000-8000-0000000000ff';
const BODY = 'SECRET-BODY-ONE';
const NEXT = 'SECRET-BODY-TWO';

beforeEach(async () => {
  await resetDb(db);
  await db.insert(municipality).values([
    { id: cityA, slug: 'admin-protocols-a', name: 'עיר א' },
    { id: cityB, slug: 'admin-protocols-b', name: 'עיר ב' },
  ]);
});

const revisions = () => db.select().from(protocolRevision).orderBy(asc(protocolRevision.revision));
const audits = () => db.select().from(auditLog).orderBy(asc(auditLog.createdAt), asc(auditLog.id));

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
const input = (over: Partial<Input> = {}): Input => ({ title: 'תקנון לבדיקה', date: '2026-11-10', body: BODY, ...over });
const create = (over: Partial<Input> = {}, city = cityA) => saveProtocol(db, city, null, input(over), null);

async function created(over: Partial<Input> = {}): Promise<string> {
  const result = await create(over);
  if (!result.ok) throw new Error(`create refused: ${JSON.stringify(result)}`);
  return result.id;
}

describe('saveProtocol: create', () => {
  it('creates version 1, hidden, with no event, a revision and an audit row without the text', async () => {
    const result = await create({ title: '  תקנון   חדש ', date: '2026-11-10' });
    expect(result).toMatchObject({ ok: true, version: 1, changed: true });
    const [row] = await db.select().from(protocol);
    expect(row).toMatchObject({
      municipalityId: cityA, eventId: null, title: 'תקנון חדש', heldOn: '2026-11-10', body: BODY, visible: false, status: 'active', version: 1,
    });
    expect(await revisions()).toMatchObject([{ revision: 1, title: 'תקנון חדש', heldOn: '2026-11-10', visible: false }]);
    const log = await audits();
    expect(log).toMatchObject([{ action: 'protocol.add', targetType: 'protocol' }]);
    expect(JSON.stringify(log)).not.toContain('SECRET-');
  });

  it('publishes only when chosen', async () => {
    const hidden = await created();
    const shown = await created({ visible: true });
    expect((await listPublicProtocols(db, cityA)).map((entry) => entry.id)).toEqual([shown]);
    expect(await getPublicProtocol(db, cityA, hidden)).toBeNull();
  });

  it('accepts a file alone, storing no body', async () => {
    const fileId = await seedFile();
    const id = await created({ body: '   ', fileId });
    expect(await getProtocol(db, cityA, id)).toMatchObject({ body: null, file: { id: fileId, name: 'קובץ לבדיקה.pdf' }, hasFile: true });
  });

  it('refuses a title that is empty or too long, and a day that does not exist', async () => {
    expect(await create({ title: ' ​ ' })).toMatchObject({ ok: false, reason: 'invalid', errors: { title: 'required' } });
    expect(await create({ title: 'א'.repeat(121) })).toMatchObject({ errors: { title: 'too_long' } });
    expect(await create({ title: 'א'.repeat(120) })).toMatchObject({ ok: true });
    expect(await create({ date: '' })).toMatchObject({ errors: { date: 'required' } });
    for (const date of ['2026-02-30', '2026-13-01', '10.11.2026', '2026-1-1', 'soon']) {
      expect(await create({ date })).toMatchObject({ ok: false, errors: { date: 'invalid' } });
    }
  });

  it('refuses neither text nor file, and a text over the limit', async () => {
    expect(await create({ body: null })).toMatchObject({ ok: false, errors: { body: 'required' } });
    expect(await create({ body: 'א'.repeat(50001) })).toMatchObject({ errors: { body: 'too_long' } });
    expect(await create({ body: 'א'.repeat(50000) })).toMatchObject({ ok: true });
  });

  it("refuses another municipality's, an unknown or a malformed file", async () => {
    for (const fileId of [await seedFile(cityB), UNKNOWN, 'not-a-uuid']) {
      expect(await create({ fileId })).toMatchObject({ ok: false, errors: { file: 'invalid_choice' } });
    }
  });

  it('expects no version for a new protocol, and an old one for no other', async () => {
    expect(await saveProtocol(db, cityA, null, input(), 3)).toMatchObject({ ok: false, reason: 'conflict' });
  });
});

describe('saveProtocol: update', () => {
  it('keeps every version as a revision and records only that the body changed', async () => {
    const id = await created();
    expect(await saveProtocol(db, cityA, id, input({ title: 'כותרת חדשה', body: NEXT }), 1)).toMatchObject({ ok: true, version: 2, changed: true });
    expect((await revisions()).map((r) => [r.revision, r.title])).toEqual([[1, 'תקנון לבדיקה'], [2, 'כותרת חדשה']]);
    const update = (await audits()).find((entry) => entry.action === 'protocol.update');
    expect(update?.after).toMatchObject({ title: 'כותרת חדשה', bodyChanged: true });
    expect(JSON.stringify(await audits())).not.toContain('SECRET-');
  });

  it('changes the day alone, and writes nothing when nothing changed', async () => {
    const id = await created();
    expect(await saveProtocol(db, cityA, id, input(), 1)).toMatchObject({ ok: true, changed: false, version: 1 });
    expect(await revisions()).toHaveLength(1);
    expect(await saveProtocol(db, cityA, id, input({ date: '2026-11-11' }), 1)).toMatchObject({ ok: true, changed: true, version: 2 });
    expect(await getProtocol(db, cityA, id)).toMatchObject({ date: '2026-11-11' });
  });

  it('keeps the visibility when none is sent, and the file when none is sent', async () => {
    const fileId = await seedFile();
    const id = await created({ visible: true, fileId });
    expect(await saveProtocol(db, cityA, id, input({ body: NEXT }), 1)).toMatchObject({ ok: true, version: 2 });
    expect(await getProtocol(db, cityA, id)).toMatchObject({ visible: true, hasFile: true });
    expect(await saveProtocol(db, cityA, id, input({ body: NEXT, visible: false }), 2)).toMatchObject({ ok: true, version: 3 });
    expect(await getProtocol(db, cityA, id)).toMatchObject({ visible: false });
    expect((await revisions()).map((r) => r.visible)).toEqual([true, true, false]);
  });

  it('refuses a stale version, and writes one of many changes made from the same version', async () => {
    const id = await created();
    expect(await saveProtocol(db, cityA, id, input({ body: NEXT }), 7)).toMatchObject({ ok: false, reason: 'conflict' });
    const results = await Promise.all(
      ['א', 'ב', 'ג', 'ד'].map((letter) => saveProtocol(db, cityA, id, input({ body: letter }), 1)),
    );
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok && r.reason === 'conflict')).toHaveLength(3);
  });

  it('can be neither read, saved nor archived from another municipality, or by a bad id', async () => {
    const id = await created();
    expect(await getProtocol(db, cityB, id)).toBeNull();
    expect(await listProtocols(db, cityB)).toEqual([]);
    expect(await saveProtocol(db, cityB, id, input({ body: NEXT }), 1)).toMatchObject({ ok: false, reason: 'not_found' });
    expect(await setProtocolArchived(db, cityB, id, true)).toMatchObject({ ok: false, reason: 'not_found' });
    for (const bad of ['', 'x', UNKNOWN]) {
      expect(await getProtocol(db, cityA, bad)).toBeNull();
      expect(await saveProtocol(db, cityA, bad, input(), 1)).toMatchObject({ reason: 'not_found' });
    }
    const [row] = await db.select().from(protocol).where(eq(protocol.id, id));
    expect(row).toMatchObject({ version: 1, body: BODY });
  });

  it('is told before a file is stored what a save would refuse', async () => {
    const id = await created();
    expect(await refuseProtocolSave(db, cityA, id, input(), 1, false)).toBeNull();
    expect(await refuseProtocolSave(db, cityA, id, input(), 2, false)).toMatchObject({ reason: 'conflict' });
    expect(await refuseProtocolSave(db, cityA, null, input({ title: '' }), null, false)).toMatchObject({ reason: 'invalid' });
    expect(await refuseProtocolSave(db, cityA, null, input({ body: null }), null, true)).toBeNull();
  });
});

describe('setProtocolArchived', () => {
  it('hides from visitors and restores with the visibility it had, deleting nothing, once each', async () => {
    const id = await created({ visible: true });
    expect(await setProtocolArchived(db, cityA, id, true, 1)).toMatchObject({ ok: true, version: 2, changed: true });
    expect(await listPublicProtocols(db, cityA)).toEqual([]);
    expect(await setProtocolArchived(db, cityA, id, true, 2)).toMatchObject({ ok: true, changed: false });
    expect(await setProtocolArchived(db, cityA, id, false, 2)).toMatchObject({ ok: true, version: 3, changed: true });
    expect(await listPublicProtocols(db, cityA)).toHaveLength(1);
    expect((await audits()).map((entry) => entry.action)).toEqual(['protocol.add', 'protocol.archive', 'protocol.restore']);
    expect(await revisions()).toHaveLength(3);
  });

  it('makes a form opened before it stale', async () => {
    const id = await created();
    expect(await setProtocolArchived(db, cityA, id, true, 1)).toMatchObject({ ok: true });
    expect(await setProtocolArchived(db, cityA, id, false, 1)).toMatchObject({ ok: false, reason: 'conflict' });
  });
});

describe('listProtocols and getProtocol', () => {
  it('lists every protocol, hidden and archived too, the newest day first, without the text', async () => {
    const old = await created({ title: 'ישן', date: '2025-01-01' });
    const hidden = await created({ title: 'חבוי', date: '2026-05-05' });
    const shown = await created({ title: 'גלוי', date: '2026-11-10', visible: true });
    await setProtocolArchived(db, cityA, old, true);
    const list = await listProtocols(db, cityA);
    expect(list.map((entry) => entry.id)).toEqual([shown, hidden, old]);
    expect(list.map((entry) => [entry.visible, entry.archived])).toEqual([[true, false], [false, false], [false, true]]);
    expect(JSON.stringify(list)).not.toContain('SECRET-');
  });

  it("gives one protocol's text and file", async () => {
    const fileId = await seedFile();
    const id = await created({ fileId });
    expect(await getProtocol(db, cityA, id)).toMatchObject({ id, title: 'תקנון לבדיקה', date: '2026-11-10', body: BODY, file: { id: fileId } });
  });
});
