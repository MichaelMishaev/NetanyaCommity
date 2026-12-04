import { randomBytes, randomUUID } from 'node:crypto';
import { asc } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  academicYear, auditLog, fileCategory, libraryItem, libraryVersion, municipality, storedFile,
} from '@/db/schema';
import { listPublicLibrary } from '@/server/library';
import { getTestDb, resetDb } from '@/test/db';
import * as service from './service';

vi.mock('server-only', () => ({}));

const db = getTestDb();

// The names and argument shapes this file assumes. Rebind here if the service differs.
type Result = { ok: boolean; id?: string; changed?: boolean; reason?: string };
type NewItem = { title: string; categoryId: string; description: string; visible: boolean; fileId: string };
type Call = (...args: unknown[]) => Promise<Result>;
function call(name: string, ...args: unknown[]): Promise<Result> {
  const found = (service as unknown as Record<string, Call | undefined>)[name];
  if (!found) throw new Error(`The service exports no ${name}`);
  return found(db, ...args);
}

const addCategory = (m: string, name: string) => call('addCategory', m, name);
const renameCategory = (m: string, id: string, name: string) => call('renameCategory', m, id, name);
const setCategoryArchived = (m: string, id: string, archived: boolean) => call('setCategoryArchived', m, id, archived);
const addItem = (m: string, input: NewItem) => call('addItem', m, input);
const updateItem = (m: string, id: string, input: { title: string; categoryId: string; description: string }) =>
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

async function newCategory(name = 'טפסים', m = cityA) {
  return idFrom(await addCategory(m, name));
}

async function newItem(values: Partial<NewItem> = {}) {
  const categoryId = values.categoryId ?? (await newCategory());
  const fileId = values.fileId ?? (await file());
  const input = { title: 'נוהל לבדיקה', description: '', visible: false, ...values, categoryId, fileId };
  return { id: idFrom(await addItem(cityA, input)), categoryId, fileId };
}

/** The change adds exactly one audit row, of this target, in this municipality. */
async function audited(targetType: 'file_category' | 'library_item', run: () => Promise<Result>) {
  const before = (await audits()).length;
  const result = await run();
  expect(result).toMatchObject({ ok: true, changed: true });
  const rows = await audits();
  expect(rows).toHaveLength(before + 1);
  const added = rows.filter((row) => row.targetType === targetType && row.targetId === result.id);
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

describe('categories', () => {
  it('are added, renamed, archived and restored, each change audited and nothing deleted', async () => {
    await audited('file_category', () => addCategory(cityA, 'טפסים'));
    const [{ id } = { id: '' }] = await categories();
    await audited('file_category', () => renameCategory(cityA, id, 'נהלים'));
    await repeated(() => renameCategory(cityA, id, 'נהלים'));
    await audited('file_category', () => setCategoryArchived(cityA, id, true));
    await repeated(() => setCategoryArchived(cityA, id, true));
    expect(await categories()).toMatchObject([{ id, name: 'נהלים', status: 'archived' }]);
    await audited('file_category', () => setCategoryArchived(cityA, id, false));
  });

  it('refuses a duplicate name, an empty one and a long one, per municipality', async () => {
    await newCategory('טפסים');
    const other = await newCategory('נהלים');
    await refused(() => addCategory(cityA, '  טפסים  '), 'invalid');
    await refused(() => renameCategory(cityA, other, 'טפסים'), 'invalid');
    await refused(() => addCategory(cityA, '   '), 'invalid');
    await refused(() => addCategory(cityA, 'א'.repeat(61)), 'invalid');
    await newCategory('טפסים', cityB);
  });
});

describe('items', () => {
  it('start with version 1 and the chosen visibility, and are audited', async () => {
    const categoryId = await newCategory();
    const fileId = await file();
    await audited('library_item', () =>
      addItem(cityA, { title: 'נוהל', categoryId, description: '', visible: false, fileId }),
    );
    const [row] = await items();
    expect(row).toMatchObject({ municipalityId: cityA, categoryId, title: 'נוהל', description: null, visible: false, status: 'active' });
    expect(await versions()).toMatchObject([{ itemId: row?.id, fileId, version: 1 }]);
    expect(await listPublicLibrary(db, cityA)).toEqual([]);
  });

  it('are edited, shown, hidden, archived and restored; repeats change nothing', async () => {
    const { id, categoryId } = await newItem();
    const edit = { title: 'כותרת חדשה', categoryId, description: 'תיאור' };
    await audited('library_item', () => updateItem(cityA, id, edit));
    await repeated(() => updateItem(cityA, id, edit));
    await audited('library_item', () => setItemVisible(cityA, id, true));
    await repeated(() => setItemVisible(cityA, id, true));
    expect(await listPublicLibrary(db, cityA)).toMatchObject([{ items: [{ id, title: 'כותרת חדשה' }] }]);
    await audited('library_item', () => setItemArchived(cityA, id, true));
    await repeated(() => setItemArchived(cityA, id, true));
    expect(await listPublicLibrary(db, cityA)).toEqual([]);
    expect(await items()).toHaveLength(1);
    expect(await versions()).toHaveLength(1);
    await audited('library_item', () => setItemArchived(cityA, id, false));
  });

  it('keep earlier versions when the file is replaced', async () => {
    const { id, fileId } = await newItem({ visible: true });
    const next = await file();
    await audited('library_item', () => addVersion(cityA, id, next));
    expect(await versions()).toMatchObject([
      { itemId: id, fileId, version: 1 },
      { itemId: id, fileId: next, version: 2 },
    ]);
    expect(await db.select().from(storedFile)).toHaveLength(2);
    expect((await listPublicLibrary(db, cityA))[0]?.items[0]?.file.id).toBe(next);
    await repeated(() => addVersion(cityA, id, next));
  });

  it('refuses a missing title, a long one and a long description', async () => {
    const categoryId = await newCategory();
    const fileId = await file();
    const input = { title: 'נוהל', categoryId, description: '', visible: false, fileId };
    await refused(() => addItem(cityA, { ...input, title: '  ' }), 'invalid');
    await refused(() => addItem(cityA, { ...input, title: 'א'.repeat(121) }), 'invalid');
    await refused(() => addItem(cityA, { ...input, description: 'א'.repeat(501) }), 'invalid');
  });
});

describe('a double submit adds nothing', () => {
  const SHA = 'b'.repeat(64);
  const input = (categoryId: string, fileId: string) => ({
    title: 'נוהל', categoryId, description: '', visible: false, fileId,
  });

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

  it.each([false, true])('addItem with the same title, category and content (visible: %s)', async (visible) => {
    const categoryId = await newCategory();
    const first = { ...input(categoryId, await file(cityA, SHA)), visible };
    const id = idFrom(await addItem(cityA, first));
    const again = await file(cityA, SHA);
    await nothingAdded(id, () => addItem(cityA, { ...first, fileId: again }));
  });

  it('addItem adds when the title, the category or the content differs', async () => {
    const categoryId = await newCategory();
    const other = await newCategory('נהלים');
    const same = async () => input(categoryId, await file(cityA, SHA));
    const ids = [
      idFrom(await addItem(cityA, await same())),
      idFrom(await addItem(cityA, { ...(await same()), title: 'אחר' })),
      idFrom(await addItem(cityA, { ...(await same()), categoryId: other })),
      idFrom(await addItem(cityA, input(categoryId, await file()))),
    ];
    expect(new Set(ids).size).toBe(4);
    expect(await items()).toHaveLength(4);
  });

  it('addItem adds again once the earlier item is archived', async () => {
    const categoryId = await newCategory();
    const id = idFrom(await addItem(cityA, input(categoryId, await file(cityA, SHA))));
    await setItemArchived(cityA, id, true);
    expect(idFrom(await addItem(cityA, input(categoryId, await file(cityA, SHA))))).not.toBe(id);
    expect(await items()).toHaveLength(2);
  });

  it('two addItem calls at the same time make one item', async () => {
    const categoryId = await newCategory();
    const uploads = [await file(cityA, SHA), await file(cityA, SHA)];
    const results = await Promise.all(uploads.map((fileId) => addItem(cityA, input(categoryId, fileId))));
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
  it("never uses another municipality's category or file", async () => {
    const { id, categoryId, fileId } = await newItem();
    const foreignCategory = await newCategory('של עיר ב', cityB);
    const foreignFile = await file(cityB);
    const input = { title: 'אחר', categoryId, description: '', visible: true, fileId };
    await refused(() => addItem(cityA, { ...input, categoryId: foreignCategory }));
    await refused(() => addItem(cityA, { ...input, fileId: foreignFile }));
    await refused(() => updateItem(cityA, id, { title: 'אחר', categoryId: foreignCategory, description: '' }));
    await refused(() => addVersion(cityA, id, foreignFile));
  });

  it('does not find an item or a category from another municipality, or by a bad id', async () => {
    const { id, categoryId } = await newItem();
    const foreignFile = await file(cityB);
    for (const [m, itemId, catId] of [
      [cityB, id, categoryId],
      [cityA, randomUUID(), randomUUID()],
      [cityA, 'not-a-uuid', 'not-a-uuid'],
    ] as const) {
      await refused(() => renameCategory(m, catId, 'שם אחר'), 'not_found');
      await refused(() => setCategoryArchived(m, catId, true), 'not_found');
      await refused(() => setItemVisible(m, itemId, true), 'not_found');
      await refused(() => setItemArchived(m, itemId, true), 'not_found');
      await refused(() => addVersion(m, itemId, foreignFile));
    }
  });
});
