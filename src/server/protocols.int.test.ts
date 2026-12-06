import { beforeEach, describe, expect, it } from 'vitest';
import { municipality, protocol, storedFile } from '@/db/schema';
import { getTestDb, resetDb } from '@/test/db';
import { getPublicProtocol, listPublicProtocols } from './protocols';

const db = getTestDb();

// Synthetic data only.
const cityA = '73000000-0000-4000-8000-000000000001';
const cityB = '73000000-0000-4000-8000-000000000002';
const UNKNOWN = '73000000-0000-4000-8000-0000000000ff';
const BAD_IDS = ['', 'not-a-uuid', '1', "' OR '1'='1", UNKNOWN, `${UNKNOWN}-extra`, 'abc\u0000'];
const SECRET = 'SECRET-HIDDEN-BODY';

beforeEach(async () => {
  await resetDb(db);
  await db.insert(municipality).values([
    { id: cityA, slug: 'public-protocols-a', name: 'עיר א' },
    { id: cityB, slug: 'public-protocols-b', name: 'עיר ב' },
  ]);
});

async function seedProtocol(values: Partial<typeof protocol.$inferInsert> = {}): Promise<string> {
  const [row] = await db
    .insert(protocol)
    .values({ municipalityId: cityA, title: 'פרוטוקול לבדיקה', heldOn: '2026-11-10', body: 'תוכן לבדיקה', visible: true, ...values })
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
  it('hides a protocol by default, active, at version 1, with no event', async () => {
    await db.insert(protocol).values({ municipalityId: cityA, title: 'כותרת', heldOn: '2026-11-10', body: 'תוכן' });
    const [row] = await db.select().from(protocol);
    expect(row).toMatchObject({ visible: false, status: 'active', version: 1, fileId: null, eventId: null });
  });

  it('needs a title of 1 to 120 characters, a day, and a body or a file, in its own municipality', async () => {
    const base = { municipalityId: cityA, heldOn: '2026-11-10', body: 'תוכן' };
    await expect(db.insert(protocol).values({ ...base, title: '' })).rejects.toThrow();
    await expect(db.insert(protocol).values({ ...base, title: 'א'.repeat(121) })).rejects.toThrow();
    await expect(db.insert(protocol).values({ ...base, title: 'כותרת', heldOn: 'not a date' })).rejects.toThrow();
    await expect(db.insert(protocol).values({ municipalityId: cityA, title: 'כותרת', heldOn: '2026-11-10' })).rejects.toThrow();
    const foreignFile = await seedFile(cityB);
    await expect(
      db.insert(protocol).values({ municipalityId: cityA, title: 'כותרת', heldOn: '2026-11-10', fileId: foreignFile }),
    ).rejects.toThrow();
  });
});

describe('what visitors see', () => {
  it('lists visible active protocols, newest day first, by their own title and day', async () => {
    const fileId = await seedFile();
    const olderId = await seedProtocol({ title: 'ישן', heldOn: '2026-03-10' });
    const newerId = await seedProtocol({ title: 'חדש', heldOn: '2026-11-11', body: null, fileId });
    expect(await listPublicProtocols(db, cityA)).toEqual([
      { id: newerId, title: 'חדש', date: '2026-11-11', hasFile: true },
      { id: olderId, title: 'ישן', date: '2026-03-10', hasFile: false },
    ]);
  });

  it('gives one protocol with its body, line breaks kept, and its file', async () => {
    const fileId = await seedFile();
    const id = await seedProtocol({ body: 'שורה א\n\nשורה ב', fileId });
    const found = await getPublicProtocol(db, cityA, id);
    expect(found).toMatchObject({
      id,
      title: 'פרוטוקול לבדיקה',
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
    const id = await seedProtocol({ body: SECRET, fileId: await seedFile(), ...values });
    expect(await listPublicProtocols(db, cityA)).toEqual([]);
    expect(await getPublicProtocol(db, cityA, id)).toBeNull();
  });

  it("never gives another municipality's protocol, and answers null for malformed ids", async () => {
    const id = await seedProtocol({ municipalityId: cityB });
    expect(await listPublicProtocols(db, cityA)).toEqual([]);
    expect(await getPublicProtocol(db, cityA, id)).toBeNull();
    for (const bad of BAD_IDS) expect(await getPublicProtocol(db, cityA, bad)).toBeNull();
    expect(await listPublicProtocols(db, cityB)).toHaveLength(1);
  });
});
