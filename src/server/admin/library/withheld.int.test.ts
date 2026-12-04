import { randomUUID } from 'node:crypto';
import { asc } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  academicYear, auditLog, fileCategory, libraryItem, libraryVersion, municipality, storedFile,
} from '@/db/schema';
import { nameKey } from '@/lib/name-key';
import { listPublicLibrary } from '@/server/library';
import { getTestDb, resetDb } from '@/test/db';
import { addItem, addVersion, setItemVisible, updateItem } from './service';

// D-047: a withheld file (saved in a category archived before D-046) cannot be made visible, and the oldest of
// several equal files is taken. Synthetic data only.
vi.mock('server-only', () => ({}));

const db = getTestDb();
const city = '77000000-0000-4000-8000-000000000001';
const SHA = 'c'.repeat(64);

beforeEach(async () => {
  await resetDb(db);
  await db.insert(municipality).values({ id: city, slug: 'withheld-a', name: 'עיר א' });
  await db.insert(academicYear).values({
    municipalityId: city, label: 'שנה', startsOn: '2026-09-01', endsOn: '2027-08-31', isCurrent: true,
  });
});
afterAll(async () => {
  await resetDb(db);
});

const snapshot = async () => ({
  items: await db.select().from(libraryItem).orderBy(asc(libraryItem.id)),
  versions: await db.select().from(libraryVersion).orderBy(asc(libraryVersion.itemId), asc(libraryVersion.version)),
  audits: await db.select().from(auditLog).orderBy(asc(auditLog.createdAt)),
});

async function file(sha256 = SHA): Promise<string> {
  const id = randomUUID();
  await db.insert(storedFile).values({
    id, municipalityId: city, storageKey: id, originalName: 'a.pdf', contentType: 'application/pdf', size: 10, sha256,
  });
  return id;
}

async function category(status: 'active' | 'archived'): Promise<string> {
  const id = randomUUID();
  const name = `קטגוריה ${id}`;
  await db.insert(fileCategory).values({ id, municipalityId: city, name, nameKey: nameKey(name), status });
  return id;
}

async function stored(values: Partial<typeof libraryItem.$inferInsert> = {}): Promise<string> {
  const id = randomUUID();
  await db.insert(libraryItem).values({ id, municipalityId: city, title: 'קובץ ישן', visible: false, ...values });
  await db.insert(libraryVersion).values({ itemId: id, fileId: await file(), version: 1 });
  return id;
}

const withheld = async (values: Partial<typeof libraryItem.$inferInsert> = {}) =>
  stored({ categoryId: await category('archived'), ...values });

const row = async (id: string) => (await snapshot()).items.find((item) => item.id === id);

/** `invalid` on the visibility field, and no item, version or audit row changes. */
async function refusedToShow(run: () => Promise<unknown>) {
  const before = await snapshot();
  expect(await run()).toEqual({ ok: false, reason: 'invalid', errors: { visible: 'invalid_choice' } });
  expect(await snapshot()).toEqual(before);
}

describe.each([false, true])('a withheld file, stored visible: %s', (visible) => {
  it('updateItem refuses to make it visible, and keeps the new title out too', async () => {
    const id = await withheld({ visible });
    await refusedToShow(() =>
      updateItem(db, city, id, { title: 'כותרת חדשה', description: 'תיאור', visible: true }),
    );
  });

  it('updateItem refuses it when nothing else differs', async () => {
    const id = await withheld({ visible });
    await refusedToShow(() => updateItem(db, city, id, { title: 'קובץ ישן', description: '', visible: true }));
  });

  it('setItemVisible(true) is refused', async () => {
    const id = await withheld({ visible });
    await refusedToShow(() => setItemVisible(db, city, id, true));
  });

  it('is refused while archived as well', async () => {
    const id = await withheld({ visible, status: 'archived' });
    await refusedToShow(() => setItemVisible(db, city, id, true));
    await refusedToShow(() => updateItem(db, city, id, { title: 'אחר', description: '', visible: true }));
  });

  it('title and description are still edited, with the visibility left alone and one audit row', async () => {
    const id = await withheld({ visible });
    const result = await updateItem(db, city, id, { title: 'כותרת חדשה', description: 'תיאור' });
    expect(result).toEqual({ ok: true, id, changed: true });
    expect(await row(id)).toMatchObject({ title: 'כותרת חדשה', description: 'תיאור', visible });
    expect((await snapshot()).audits).toMatchObject([{ targetId: id, action: 'library_item.update' }]);
    expect(await listPublicLibrary(db, city)).toEqual([]);
  });
});

describe('hiding a withheld file is allowed', () => {
  it('with setItemVisible(false)', async () => {
    const id = await withheld({ visible: true });
    expect(await setItemVisible(db, city, id, false)).toEqual({ ok: true, id, changed: true });
    expect(await row(id)).toMatchObject({ visible: false });
    expect((await snapshot()).audits).toMatchObject([{ targetId: id, action: 'library_item.hide' }]);
  });

  it('with updateItem(visible: false), together with a new title', async () => {
    const id = await withheld({ visible: true });
    const result = await updateItem(db, city, id, { title: 'אחר', description: '', visible: false });
    expect(result).toEqual({ ok: true, id, changed: true });
    expect(await row(id)).toMatchObject({ title: 'אחר', visible: false });
    expect((await snapshot()).audits).toHaveLength(1);
  });
});

describe('a file of an active old category is not withheld', () => {
  it('is made visible by either call', async () => {
    const categoryId = await category('active');
    const first = await stored({ categoryId });
    const second = await stored({ categoryId, title: 'אחר' });
    expect(await setItemVisible(db, city, first, true)).toMatchObject({ ok: true, changed: true });
    expect(await updateItem(db, city, second, { title: 'אחר', description: '', visible: true })).toMatchObject({
      ok: true,
      changed: true,
    });
    expect(await listPublicLibrary(db, city)).toHaveLength(2);
  });
});

describe('several equal files', () => {
  it('a repeat answers with the oldest, whatever order they are stored in', async () => {
    // Inserted newest first, so that neither the insertion order nor luck finds the oldest.
    const day = (n: number) => new Date(`2026-10-0${n}T10:00:00Z`);
    const ids: string[] = [];
    for (const n of [5, 4, 3, 2, 1]) ids.push(await stored({ createdAt: day(n) }));
    const oldest = ids.at(-1) as string;
    // Neither an archived nor a withheld one counts, however old.
    await stored({ createdAt: new Date('2026-09-01T10:00:00Z'), status: 'archived' });
    await withheld({ createdAt: new Date('2026-09-02T10:00:00Z') });
    const before = await snapshot();

    const fileId = await file();
    const result = await addItem(db, city, { title: 'קובץ ישן', description: '', visible: false, fileId });

    expect(result).toEqual({ ok: true, id: oldest, changed: false });
    expect(await snapshot()).toEqual(before);
  });
});

describe.each([false, true])('no new version of a withheld file, stored visible: %s', (visible) => {
  it.each<['active' | 'archived', string, string]>([
    ['active', 'other content', 'd'.repeat(64)],
    ['active', 'the current content again', SHA],
    ['archived', 'other content', 'd'.repeat(64)],
  ])('item %s, %s: refused, no row changed and nothing audited', async (status, _name, sha256) => {
    const id = await withheld({ visible, status });
    const fileId = await file(sha256);
    await refusedToShow(() => addVersion(db, city, id, fileId));
  });
});

describe('who a new version is still for', () => {
  it('a file of an active old category gets one', async () => {
    const id = await stored({ categoryId: await category('active') });
    expect(await addVersion(db, city, id, await file('d'.repeat(64)))).toEqual({ ok: true, id, changed: true });
    expect((await snapshot()).versions).toHaveLength(2);
  });

  it("another municipality's withheld file is not found, not described", async () => {
    const id = await withheld();
    const other = '77000000-0000-4000-8000-000000000002';
    await db.insert(municipality).values({ id: other, slug: 'withheld-b', name: 'עיר ב' });
    const fileId = await file('d'.repeat(64));
    const before = await snapshot();
    expect(await addVersion(db, other, id, fileId)).toEqual({ ok: false, reason: 'not_found' });
    expect(await snapshot()).toEqual(before);
  });
});
