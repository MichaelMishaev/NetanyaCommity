import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { asc, eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  academicYear, auditLog, fileCategory, libraryItem, libraryVersion, municipality, storedFile,
} from '@/db/schema';
import { nameKey } from '@/lib/name-key';
import { readAdminConfig } from '@/server/admin/config';
import { setItemVisible, updateItem } from '@/server/admin/library/service';
import { createSessionToken } from '@/server/admin/session';
import { getTestDb, resetDb } from '@/test/db';
import { POST as postVersion } from './[id]/route';
import { POST } from './route';

// D-047: a duplicate upload adds nothing, and says "saved" only when the chosen visibility is the existing one.
// Synthetic data only.
const { state } = vi.hoisted(() => ({ state: { token: undefined as string | undefined } }));

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));
vi.mock('next/headers', () => ({
  headers: async () => new Headers(),
  cookies: async () => ({
    get: (name: string) => (name === 'admin_session' && state.token !== undefined ? { name, value: state.token } : undefined),
    set: () => {},
  }),
}));
vi.mock('@/db/client', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/db/client')>();
  const { getTestDb: testDb } = await import('@/test/db');
  return { ...original, getDb: () => testDb() };
});

const db = getTestDb();
const city = '78000000-0000-4000-8000-000000000001';
const PASSWORD_HASH =
  'scrypt:tETC3giIK8ED_BBYQw9LHQ:OKUfobuasJ7XXa-lb5uKr0M4ruX4ZlpxS_wbnzOZskU3Z2yWXHNWBQDdll1nfx5hUE8LIc7uu4KiAVFqnXixlQ';
const BODY = '%PDF-1.7\nsynthetic\n%%EOF\n';
const TITLE = 'נוהל לבדיקה';
const LIST = '/admin/library';

let dir: string;

beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'netanya-upload-'));
});
afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
  await resetDb(db);
});
beforeEach(async () => {
  vi.stubEnv('FILE_STORAGE_DIR', dir);
  for (const name of ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET']) vi.stubEnv(name, undefined);
  vi.stubEnv('MUNICIPALITY_SLUG', 'upload-a');
  vi.stubEnv('ADMIN_PASSWORD_HASH', PASSWORD_HASH);
  vi.stubEnv('ADMIN_SESSION_SECRET', 'synthetic-session-secret-for-tests-0001');
  const config = readAdminConfig(process.env);
  if (!config) throw new Error('The test admin configuration was refused');
  state.token = createSessionToken(config, Date.now());
  await resetDb(db);
  await db.insert(municipality).values({ id: city, slug: 'upload-a', name: 'עיר א' });
  await db.insert(academicYear).values({
    municipalityId: city, label: 'שנה', startsOn: '2026-09-01', endsOn: '2027-08-31', isCurrent: true,
  });
});
afterEach(() => {
  vi.unstubAllEnvs();
});

/** `visible: null` sends no field. */
function upload(visible: 'true' | 'false' | null, description = ''): Promise<Response> {
  const form = new FormData();
  form.set('title', TITLE);
  form.set('description', description);
  if (visible !== null) form.set('visible', visible);
  form.set('file', new File([BODY], 'a.pdf', { type: 'application/pdf' }));
  return POST(new Request('http://localhost/admin/library/upload', { method: 'POST', body: form }));
}

const items = () => db.select().from(libraryItem).orderBy(asc(libraryItem.createdAt), asc(libraryItem.id));

/** What the library holds. The uploaded blob's own record is not part of it. */
const snapshot = async () => ({
  items: await items(),
  versions: await db.select().from(libraryVersion).orderBy(asc(libraryVersion.itemId), asc(libraryVersion.version)),
  audits: await db.select().from(auditLog).orderBy(asc(auditLog.createdAt)),
});

async function first(visible: boolean, description = ''): Promise<string> {
  const response = await upload(visible ? 'true' : 'false', description);
  expect(response.headers.get('location')).toBe(LIST);
  const [row] = await items();
  if (!row) throw new Error('nothing was added');
  return row.id;
}

/** An equal item put straight into the database, as renaming or old data can leave several. */
async function equalItem(createdAt: Date, visible: boolean, description: string | null = null): Promise<string> {
  const [file] = await db.select().from(storedFile).limit(1);
  const fileId = randomUUID();
  await db.insert(storedFile).values({
    id: fileId, municipalityId: city, storageKey: fileId, originalName: 'a.pdf', contentType: 'application/pdf',
    size: BODY.length, sha256: file?.sha256 as string,
  });
  const id = randomUUID();
  await db.insert(libraryItem).values({ id, municipalityId: city, title: TITLE, description, visible, createdAt });
  await db.insert(libraryVersion).values({ itemId: id, fileId, version: 1 });
  return id;
}

/** Between the rounds of one test. */
async function resetLibrary() {
  await resetDb(db);
  await db.insert(municipality).values({ id: city, slug: 'upload-a', name: 'עיר א' });
}

function newVersion(id: string, body: string): Promise<Response> {
  const form = new FormData();
  form.set('file', new File([body], 'a.pdf', { type: 'application/pdf' }));
  const request = new Request(`http://localhost/admin/library/upload/${id}`, { method: 'POST', body: form });
  return postVersion(request, { params: Promise.resolve({ id }) });
}

async function expectSaved(response: Response) {
  expect(response.status).toBe(303);
  expect(response.headers.get('location')).toBe(LIST);
  expect(response.headers.get('set-cookie')).not.toBeNull();
}

async function expectDuplicate(response: Response, id: string) {
  expect(response.status).toBe(303);
  expect(response.headers.get('location')).toBe(`/admin/library/${id}?error=duplicate`);
  expect(response.headers.get('set-cookie')).toBeNull();
}

describe('POST /admin/library/upload, the same title and content again', () => {
  it.each<[boolean, 'true' | 'false' | null]>([
    [false, 'false'],
    [false, null],
    [true, 'true'],
  ])('existing visible %s, sent %s: answers as saved and adds nothing', async (visible, sent) => {
    await first(visible);
    const before = await snapshot();
    await expectSaved(await upload(sent));
    expect(await snapshot()).toEqual(before);
  });

  it.each<[boolean, 'true' | 'false' | null]>([
    [false, 'true'],
    [true, 'false'],
    [true, null],
  ])('existing visible %s, sent %s: leads to the existing file and changes nothing', async (visible, sent) => {
    const id = await first(visible);
    const before = await snapshot();
    await expectDuplicate(await upload(sent), id);
    expect(await snapshot()).toEqual(before);
  });

  it("compares with the file's visibility now, not the one it was added with", async () => {
    const id = await first(false);
    await setItemVisible(db, city, id, true);
    const before = await snapshot();
    await expectDuplicate(await upload('false'), id);
    await expectSaved(await upload('true'));
    expect(await snapshot()).toEqual(before);
  });

  it.each([false, true])('among several takes the oldest (its visibility: %s)', async (oldestVisible) => {
    const added = await first(!oldestVisible);
    // Newer than the oldest, and stored before it.
    await db.update(libraryItem).set({ createdAt: new Date('2026-10-03T10:00:00Z') }).where(eq(libraryItem.id, added));
    await equalItem(new Date('2026-10-02T10:00:00Z'), !oldestVisible);
    const oldest = await equalItem(new Date('2026-10-01T10:00:00Z'), oldestVisible);
    const before = await snapshot();

    await expectSaved(await upload(oldestVisible ? 'true' : 'false'));
    await expectDuplicate(await upload(oldestVisible ? 'false' : 'true'), oldest);
    expect(await snapshot()).toEqual(before);
  });

  it('two at the same time with different visibility: one is saved, the other is told', async () => {
    const responses = await Promise.all([upload('false'), upload('true')]);
    const rows = await items();
    expect(rows).toHaveLength(1);
    const id = rows[0]?.id as string;
    expect(responses.map((response) => response.headers.get('location')).sort()).toEqual(
      [LIST, `${LIST}/${id}?error=duplicate`].sort(),
    );
  });

  it('a withheld file is not a duplicate: the upload is added, visible as chosen', async () => {
    const categoryId = randomUUID();
    await db.insert(fileCategory).values({
      id: categoryId, municipalityId: city, name: 'ישנה', nameKey: nameKey('ישנה'), status: 'archived',
    });
    const old = await first(false);
    await db.update(libraryItem).set({ categoryId }).where(eq(libraryItem.id, old));

    await expectSaved(await upload('true'));
    const rows = await items();
    expect(rows).toHaveLength(2);
    expect(rows.find((row) => row.id !== old)).toMatchObject({ visible: true, categoryId: null });
  });
});

describe('POST /admin/library/upload, the same file with another description', () => {
  it.each<[string, string, string]>([
    ['another text', 'תיאור ראשון', 'תיאור שני'],
    ['removed', 'תיאור ראשון', ''],
    ['removed, only white space sent', 'תיאור ראשון', '  \r\n '],
    ['added where there was none', '', 'תיאור שני'],
    ['a line break that became a space', 'שורה א\nשורה ב', 'שורה א שורה ב'],
  ])('%s: leads to the existing file and changes nothing', async (_name, existing, sent) => {
    for (const visible of [false, true]) {
      await resetLibrary();
      const id = await first(visible, existing);
      const before = await snapshot();
      await expectDuplicate(await upload(visible ? 'true' : 'false', sent), id);
      expect(await snapshot()).toEqual(before);
    }
  });

  it.each<[string, string, string]>([
    ['the same text', 'תיאור', 'תיאור'],
    ['CRLF for LF', 'שורה א\nשורה ב', 'שורה א\r\nשורה ב'],
    ['CR for LF', 'שורה א\nשורה ב', 'שורה א\rשורה ב'],
    ['surrounding space and line breaks', 'תיאור', ' \r\n תיאור \r\n '],
    ['none, then white space only', '', '  \r\n\t '],
  ])('stored the same (%s): answers as saved and adds nothing', async (_name, existing, sent) => {
    await first(false, existing);
    const before = await snapshot();
    await expectSaved(await upload('false', sent));
    expect(await snapshot()).toEqual(before);
  });

  it('an existing empty description is the same as none', async () => {
    const id = await first(false);
    await db.update(libraryItem).set({ description: '' }).where(eq(libraryItem.id, id));
    const before = await snapshot();
    await expectSaved(await upload('false', ''));
    expect(await snapshot()).toEqual(before);
  });

  it("compares with the file's description now, not the one it was added with", async () => {
    const id = await first(false, 'תיאור ראשון');
    await updateItem(db, city, id, { title: TITLE, description: 'תיאור שני' });
    const before = await snapshot();
    await expectDuplicate(await upload('false', 'תיאור ראשון'), id);
    await expectSaved(await upload('false', 'תיאור שני'));
    expect(await snapshot()).toEqual(before);
  });

  it('among several compares with the oldest', async () => {
    const added = await first(false, 'תיאור חדש');
    await db.update(libraryItem).set({ createdAt: new Date('2026-10-03T10:00:00Z') }).where(eq(libraryItem.id, added));
    const oldest = await equalItem(new Date('2026-10-01T10:00:00Z'), false, 'תיאור ישן');
    const before = await snapshot();
    await expectSaved(await upload('false', 'תיאור ישן'));
    await expectDuplicate(await upload('false', 'תיאור חדש'), oldest);
    expect(await snapshot()).toEqual(before);
  });

  it('two at the same time with different descriptions: one is saved, the other is told', async () => {
    const responses = await Promise.all([upload('false', 'תיאור א'), upload('false', 'תיאור ב')]);
    const rows = await items();
    expect(rows).toHaveLength(1);
    const id = rows[0]?.id as string;
    expect(responses.map((response) => response.headers.get('location')).sort()).toEqual(
      [LIST, `${LIST}/${id}?error=duplicate`].sort(),
    );
  });
});

describe('POST /admin/library/upload/<id> for a withheld file', () => {
  it.each<[boolean, string, string]>([
    [false, 'other content', '%PDF-1.7\nanother\n%%EOF\n'],
    [true, 'other content', '%PDF-1.7\nanother\n%%EOF\n'],
    [false, 'the current content again', BODY],
  ])('stored visible %s, %s: says withheld, not saved, and changes nothing', async (visible, _name, body) => {
    const categoryId = randomUUID();
    await db.insert(fileCategory).values({
      id: categoryId, municipalityId: city, name: 'ישנה', nameKey: nameKey('ישנה'), status: 'archived',
    });
    const id = await first(visible);
    await db.update(libraryItem).set({ categoryId }).where(eq(libraryItem.id, id));
    const before = await snapshot();

    const response = await newVersion(id, body);

    expect(response.status).toBe(303);
    expect(response.headers.get('location')).toBe(`${LIST}/${id}?error=withheld`);
    expect(response.headers.get('set-cookie')).toBeNull();
    expect(await snapshot()).toEqual(before);
  });

  it('a file that is not withheld still gets the version, and answers as saved', async () => {
    const id = await first(false);
    const response = await newVersion(id, '%PDF-1.7\nanother\n%%EOF\n');
    expect(response.headers.get('location')).toBe(`${LIST}/${id}`);
    expect(response.headers.get('set-cookie')).not.toBeNull();
    expect((await snapshot()).versions).toHaveLength(2);
  });
});
