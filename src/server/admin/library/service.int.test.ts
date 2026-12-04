import { randomBytes, randomUUID } from 'node:crypto';
import { asc } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  academicYear, auditLog, fileCategory, libraryItem, libraryVersion, municipality, storedFile,
} from '@/db/schema';
import { nameKey } from '@/lib/name-key';
import { findDownload } from '@/server/files/access';
import { listPublicLibrary } from '@/server/library';
import { getTestDb, resetDb } from '@/test/db';
import * as service from './service';

vi.mock('server-only', () => ({}));

const db = getTestDb();

// The names and argument shapes this file assumes. Rebind here if the service differs.
type Result = { ok: boolean; id?: string; changed?: boolean; reason?: string };
type NewItem = { title: string; description: string; visible: boolean; fileId: string };
type Call = (...args: unknown[]) => Promise<Result>;
function call(name: string, ...args: unknown[]): Promise<Result> {
  const found = (service as unknown as Record<string, Call | undefined>)[name];
  if (!found) throw new Error(`The service exports no ${name}`);
  return found(db, ...args);
}

const addItem = (m: string, input: NewItem) => call('addItem', m, input);
const updateItem = (m: string, id: string, input: { title: string; description: string }) =>
  call('updateItem', m, id, input);
const setItemVisible = (m: string, id: string, visible: boolean) => call('setItemVisible', m, id, visible);
const setItemArchived = (m: string, id: string, archived: boolean) => call('setItemArchived', m, id, archived);
const addVersion = (m: string, id: string, fileId: string) => call('addVersion', m, id, fileId);

// Synthetic data only.
const cityA = '76000000-0000-4000-8000-000000000001';
const cityB = '76000000-0000-4000-8000-000000000002';

beforeEach(async () => {
  await resetDb(db);
  await db.insert(municipality).values([
    { id: cityA, slug: 'admin-library-a', name: 'עיר א' },
    { id: cityB, slug: 'admin-library-b', name: 'עיר ב' },
  ]);
  const dates = { label: 'שנה', startsOn: '2026-09-01', endsOn: '2027-08-31', isCurrent: true };
  await db.insert(academicYear).values([
    { municipalityId: cityA, ...dates },
    { municipalityId: cityB, ...dates },
  ]);
});
afterAll(async () => {
  await resetDb(db);
});

const categories = () => db.select().from(fileCategory).orderBy(asc(fileCategory.id));
const items = () => db.select().from(libraryItem).orderBy(asc(libraryItem.id));
const versions = () => db.select().from(libraryVersion).orderBy(asc(libraryVersion.version));
const audits = () => db.select().from(auditLog).orderBy(asc(auditLog.createdAt));
const snapshot = async () => ({
  categories: await categories(), items: await items(), versions: await versions(), audits: await audits(),
});

/** A new upload. Its content is its own unless `sha256` says it holds the same bytes as another. */
async function file(municipalityId = cityA, sha256 = randomSha()): Promise<string> {
  const id = randomUUID();
  await db.insert(storedFile).values({
    id, municipalityId, storageKey: id, originalName: 'a.pdf', contentType: 'application/pdf', size: 10, sha256,
  });
  return id;
}

const randomSha = () => randomBytes(32).toString('hex');

function idFrom(result: Result): string {
  expect(result).toMatchObject({ ok: true, changed: true });
  return result.id as string;
}

async function newItem(values: Partial<NewItem> = {}) {
  const fileId = values.fileId ?? (await file());
  const input = { title: 'נוהל לבדיקה', description: '', visible: false, ...values, fileId };
  return { id: idFrom(await addItem(cityA, input)), fileId };
}

/** A category left in the database from before D-046, with a visible item saved in it. */
async function oldItem(status: 'active' | 'archived') {
  const categoryId = randomUUID();
  const name = `קטגוריה ${categoryId}`;
  await db.insert(fileCategory).values({ id: categoryId, municipalityId: cityA, name, nameKey: nameKey(name), status });
  const id = randomUUID();
  const fileId = await file();
  await db.insert(libraryItem).values({ id, municipalityId: cityA, categoryId, title: 'קובץ ישן', visible: true });
  await db.insert(libraryVersion).values({ itemId: id, fileId, version: 1 });
  return { id, categoryId, fileId };
}

const publicIds = async () =>
  ((await listPublicLibrary(db, cityA)) as unknown as { id: string }[]).map((entry) => entry.id);

/** The change adds exactly one audit row of this item, in this municipality. */
async function audited(run: () => Promise<Result>) {
  const before = (await audits()).length;
  const result = await run();
  expect(result).toMatchObject({ ok: true, changed: true });
  const rows = await audits();
  expect(rows).toHaveLength(before + 1);
  const added = rows.filter((row) => row.targetType === 'library_item' && row.targetId === result.id);
  expect(added.at(-1)).toMatchObject({ municipalityId: cityA, actor: 'admin' });
}

/** A repeat is a success that writes nothing at all. */
async function repeated(run: () => Promise<Result>) {
  const before = await snapshot();
  expect(await run()).toMatchObject({ ok: true, changed: false });
  expect(await snapshot()).toEqual(before);
}

async function refused(run: () => Promise<Result>, reason?: string) {
  const before = await snapshot();
  const result = await run();
  expect(result.ok).toBe(false);
  if (reason) expect(result.reason).toBe(reason);
  expect(await snapshot()).toEqual(before);
}

describe('categories are gone (D-046)', () => {
  it('the service has no way to read or change one', () => {
    for (const name of ['listAllFileCategories', 'addCategory', 'renameCategory', 'setCategoryArchived']) {
      expect(Object.keys(service), name).not.toContain(name);
    }
  });

  it('a new item has none, and none is created for it', async () => {
    const { id, fileId } = await newItem({ visible: true });
    expect(await items()).toMatchObject([{ id, categoryId: null }]);
    expect(await categories()).toEqual([]);
    expect(await publicIds()).toEqual([id]);
    expect(await findDownload(db, cityA, fileId, false)).not.toBeNull();
    const [added] = await audits();
    expect(added?.after).not.toHaveProperty('categoryId');
  });

  it('a category sent anyway is ignored', async () => {
    const old = await oldItem('active');
    const fileId = await file();
    const input = { title: 'חדש', description: '', visible: false, fileId, categoryId: old.categoryId };
    const id = idFrom(await addItem(cityA, input as NewItem));
    expect((await items()).find((row) => row.id === id)?.categoryId).toBeNull();
    await updateItem(cityA, id, { title: 'אחר', description: '', categoryId: old.categoryId } as never);
    expect((await items()).find((row) => row.id === id)?.categoryId).toBeNull();
  });

  it('an item saved with a category keeps showing, and keeps it through an edit', async () => {
    const { id, categoryId, fileId } = await oldItem('active');
    expect(await publicIds()).toEqual([id]);
    expect(await findDownload(db, cityA, fileId, false)).not.toBeNull();
    expect(await service.listAdminLibrary(db, cityA)).toMatchObject([{ id, withheld: false }]);
    await audited(() => updateItem(cityA, id, { title: 'כותרת חדשה', description: '' }));
    expect(await items()).toMatchObject([{ id, categoryId, title: 'כותרת חדשה' }]);
    expect(await publicIds()).toEqual([id]);
    expect(await categories()).toHaveLength(1);
  });

  it('an item of an archived category does not become public, and the admin is told', async () => {
    const { id, fileId } = await oldItem('archived');
    expect(await publicIds()).toEqual([]);
    expect(await findDownload(db, cityA, fileId, false)).toBeNull();
    expect(await findDownload(db, cityA, fileId, true)).not.toBeNull();
    expect(await service.listAdminLibrary(db, cityA)).toMatchObject([{ id, withheld: true }]);
    expect(await service.getAdminLibraryItem(db, cityA, id)).toMatchObject({ id, withheld: true });
  });

  it('uploading that file again adds a new item, rather than answering with the one nobody can publish', async () => {
    const old = await oldItem('archived');
    const [stored] = await db.select().from(storedFile);
    const fileId = await file(cityA, stored?.sha256);
    const id = idFrom(await addItem(cityA, { title: 'קובץ ישן', description: '', visible: true, fileId }));
    expect(id).not.toBe(old.id);
    expect(await publicIds()).toEqual([id]);
  });
});

describe('items', () => {
  it('start with version 1 and the chosen visibility, and are audited', async () => {
    const fileId = await file();
    await audited(() => addItem(cityA, { title: 'נוהל', description: '', visible: false, fileId }));
    const [row] = await items();
    expect(row).toMatchObject({ municipalityId: cityA, title: 'נוהל', description: null, visible: false, status: 'active' });
    expect(await versions()).toMatchObject([{ itemId: row?.id, fileId, version: 1 }]);
    expect(await listPublicLibrary(db, cityA)).toEqual([]);
  });

  it('are edited, shown, hidden, archived and restored; repeats change nothing', async () => {
    const { id } = await newItem();
    const edit = { title: 'כותרת חדשה', description: 'תיאור' };
    await audited(() => updateItem(cityA, id, edit));
    await repeated(() => updateItem(cityA, id, edit));
    await audited(() => setItemVisible(cityA, id, true));
    await repeated(() => setItemVisible(cityA, id, true));
    expect(await listPublicLibrary(db, cityA)).toMatchObject([{ id, title: 'כותרת חדשה' }]);
    await audited(() => setItemArchived(cityA, id, true));
    await repeated(() => setItemArchived(cityA, id, true));
    expect(await listPublicLibrary(db, cityA)).toEqual([]);
    expect(await items()).toHaveLength(1);
    expect(await versions()).toHaveLength(1);
    await audited(() => setItemArchived(cityA, id, false));
  });

  it('keep earlier versions when the file is replaced', async () => {
    const { id, fileId } = await newItem({ visible: true });
    const next = await file();
    await audited(() => addVersion(cityA, id, next));
    expect(await versions()).toMatchObject([
      { itemId: id, fileId, version: 1 },
      { itemId: id, fileId: next, version: 2 },
    ]);
    expect(await db.select().from(storedFile)).toHaveLength(2);
    expect(await listPublicLibrary(db, cityA)).toMatchObject([{ file: { id: next } }]);
    await repeated(() => addVersion(cityA, id, next));
  });

  it('refuses a missing title, a long one and a long description', async () => {
    const fileId = await file();
    const input = { title: 'נוהל', description: '', visible: false, fileId };
    await refused(() => addItem(cityA, { ...input, title: '  ' }), 'invalid');
    await refused(() => addItem(cityA, { ...input, title: 'א'.repeat(121) }), 'invalid');
    await refused(() => addItem(cityA, { ...input, description: 'א'.repeat(501) }), 'invalid');
  });
});

describe('a double submit adds nothing', () => {
  const SHA = 'b'.repeat(64);
  const input = (fileId: string) => ({ title: 'נוהל', description: '', visible: false, fileId });

  /** The repeat answers with the item it would have doubled, and writes no item, version or audit. */
  async function nothingAdded(id: string, run: () => Promise<Result>) {
    const before = await snapshot();
    expect(await run()).toMatchObject({ ok: true, changed: false, id });
    expect(await snapshot()).toEqual(before);
  }

  it('addVersion with the content of the current version, uploaded again', async () => {
    const { id } = await newItem({ fileId: await file(cityA, SHA) });
    const again = await file(cityA, SHA);
    await nothingAdded(id, () => addVersion(cityA, id, again));
  });

  it('addVersion with the content of an earlier version is a new version', async () => {
    const { id } = await newItem({ fileId: await file(cityA, SHA) });
    expect(await addVersion(cityA, id, await file())).toMatchObject({ ok: true, changed: true });
    const back = await file(cityA, SHA);
    expect(await addVersion(cityA, id, back)).toMatchObject({ ok: true, changed: true, id });
    expect(await versions()).toHaveLength(3);
  });

  it.each([false, true])('addItem with the same title and content (visible: %s)', async (visible) => {
    const first = { ...input(await file(cityA, SHA)), visible };
    const id = idFrom(await addItem(cityA, first));
    const again = await file(cityA, SHA);
    await nothingAdded(id, () => addItem(cityA, { ...first, fileId: again }));
  });

  it('addItem adds when the title or the content differs', async () => {
    const ids = [
      idFrom(await addItem(cityA, input(await file(cityA, SHA)))),
      idFrom(await addItem(cityA, { ...input(await file(cityA, SHA)), title: 'אחר' })),
      idFrom(await addItem(cityA, input(await file()))),
    ];
    expect(new Set(ids).size).toBe(3);
    expect(await items()).toHaveLength(3);
  });

  it('addItem adds again once the earlier item is archived', async () => {
    const id = idFrom(await addItem(cityA, input(await file(cityA, SHA))));
    await setItemArchived(cityA, id, true);
    expect(idFrom(await addItem(cityA, input(await file(cityA, SHA))))).not.toBe(id);
    expect(await items()).toHaveLength(2);
  });

  it('two addItem calls at the same time make one item', async () => {
    const uploads = [await file(cityA, SHA), await file(cityA, SHA)];
    const results = await Promise.all(uploads.map((fileId) => addItem(cityA, input(fileId))));
    expect(results.map((result) => result.ok)).toEqual([true, true]);
    expect(results.map((result) => result.changed).sort()).toEqual([false, true]);
    expect(results[0]?.id).toBe(results[1]?.id);
    expect(await items()).toHaveLength(1);
    expect(await versions()).toHaveLength(1);
  });

  it('two addVersion calls at the same time add one version', async () => {
    const { id } = await newItem();
    const uploads = [await file(cityA, SHA), await file(cityA, SHA)];
    const results = await Promise.all(uploads.map((fileId) => addVersion(cityA, id, fileId)));
    expect(results.map((result) => result.ok)).toEqual([true, true]);
    expect(results.map((result) => result.changed).sort()).toEqual([false, true]);
    expect(await versions()).toHaveLength(2);
  });
});

describe('tenancy', () => {
  it("never uses another municipality's file", async () => {
    const { id } = await newItem();
    const foreignFile = await file(cityB);
    await refused(() => addItem(cityA, { title: 'אחר', description: '', visible: true, fileId: foreignFile }));
    await refused(() => addVersion(cityA, id, foreignFile));
  });

  it('does not find an item from another municipality, or by a bad id', async () => {
    const { id } = await newItem();
    const foreignFile = await file(cityB);
    for (const [m, itemId] of [
      [cityB, id],
      [cityA, randomUUID()],
      [cityA, 'not-a-uuid'],
    ] as const) {
      await refused(() => updateItem(m, itemId, { title: 'אחר', description: '' }), 'not_found');
      await refused(() => setItemVisible(m, itemId, true), 'not_found');
      await refused(() => setItemArchived(m, itemId, true), 'not_found');
      await refused(() => addVersion(m, itemId, foreignFile));
    }
  });
});
