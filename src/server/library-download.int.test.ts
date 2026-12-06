import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { NextRequest } from 'next/server';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as route from '@/app/files/[fileId]/route';
import {
  academicYear, event, eventType, fileCategory, libraryItem, libraryVersion, municipality, protocol,
} from '@/db/schema';
import { nameKey } from '@/lib/name-key';
import { readAdminConfig } from '@/server/admin/config';
import { createSessionToken, SESSION_MS } from '@/server/admin/session';
import { storeUpload } from '@/server/files/store';
import { resetRateLimit } from '@/server/rate-limit';
import { getTestDb, resetDb } from '@/test/db';

const { state } = vi.hoisted(() => ({
  state: {
    token: undefined as string | undefined,
    /** The visitor's X-Forwarded-For. */
    client: undefined as string | undefined,
    /** How the blobs were opened, in order. */
    opened: [] as ('get' | 'stream')[],
  },
}));

vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({
  headers: async () => new Headers(state.client ? { 'x-forwarded-for': state.client } : {}),
  cookies: async () => ({
    get: (name: string) => (name === 'admin_session' && state.token !== undefined ? { name, value: state.token } : undefined),
    set: () => {},
  }),
}));
vi.mock('@/server/files/storage', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/server/files/storage')>();
  return {
    ...original,
    getStorage: (...args: Parameters<typeof original.getStorage>) => {
      const storage = original.getStorage(...args);
      if (!storage) return storage;
      const watched: typeof storage = {
        ...storage,
        put: (...put) => storage.put(...put),
        get: (key) => {
          state.opened.push('get');
          return storage.get(key);
        },
        stream: (key) => {
          state.opened.push('stream');
          return storage.stream(key);
        },
      };
      return watched;
    },
  };
});
vi.mock('@/db/client', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/db/client')>();
  const { getTestDb: testDb } = await import('@/test/db');
  return { ...original, getDb: () => testDb() };
});

const db = getTestDb();

// Synthetic data only.
const cityA = '75000000-0000-4000-8000-000000000001';
const cityB = '75000000-0000-4000-8000-000000000002';
const yearA = '75000000-0000-4000-8000-000000000011';
const yearB = '75000000-0000-4000-8000-000000000012';
const PASSWORD_HASH =
  'scrypt:tETC3giIK8ED_BBYQw9LHQ:OKUfobuasJ7XXa-lb5uKr0M4ruX4ZlpxS_wbnzOZskU3Z2yWXHNWBQDdll1nfx5hUE8LIc7uu4KiAVFqnXixlQ';
const NAME = 'דוח שנתי.pdf';
const BODY = '%PDF-1.7\nsynthetic\n%%EOF\n';

let dir: string;
let categoryA: string;
let categoryB: string;

beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'netanya-download-'));
});
afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
  await resetDb(db);
});

beforeEach(async () => {
  state.token = undefined;
  state.client = undefined;
  state.opened = [];
  resetRateLimit();
  vi.stubEnv('FILE_STORAGE_DIR', dir);
  for (const name of ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET']) vi.stubEnv(name, undefined);
  vi.stubEnv('MUNICIPALITY_SLUG', 'download-a');
  vi.stubEnv('ADMIN_PASSWORD_HASH', PASSWORD_HASH);
  vi.stubEnv('ADMIN_SESSION_SECRET', 'synthetic-session-secret-for-tests-0001');
  await resetDb(db);
  await db.insert(municipality).values([
    { id: cityA, slug: 'download-a', name: 'עיר א' },
    { id: cityB, slug: 'download-b', name: 'עיר ב' },
  ]);
  const dates = { label: 'שנה', startsOn: '2026-09-01', endsOn: '2027-08-31', isCurrent: true };
  await db.insert(academicYear).values([
    { id: yearA, municipalityId: cityA, ...dates },
    { id: yearB, municipalityId: cityB, ...dates },
  ]);
  categoryA = randomUUID();
  categoryB = randomUUID();
  await db.insert(fileCategory).values([
    { id: categoryA, municipalityId: cityA, name: 'טפסים', nameKey: nameKey('טפסים') },
    { id: categoryB, municipalityId: cityB, name: 'טפסים', nameKey: nameKey('טפסים') },
  ]);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

async function upload(municipalityId = cityA, content = BODY): Promise<string> {
  const result = await storeUpload(db, municipalityId, new File([content], NAME, { type: 'text/html' }));
  if (!result.ok) throw new Error(`upload refused: ${result.code}`);
  return result.fileId;
}

async function item(
  fileIds: string[],
  values: Partial<typeof libraryItem.$inferInsert> = {},
): Promise<void> {
  const id = randomUUID();
  await db.insert(libraryItem).values({
    id, municipalityId: cityA, categoryId: categoryA, title: 'דוח', visible: true, ...values,
  });
  await db.insert(libraryVersion).values(fileIds.map((fileId, index) => ({ itemId: id, fileId, version: index + 1 })));
}

/** A protocol on a new event, which has no type unless `typed`. */
async function meetingProtocol(
  fileId: string,
  values: Partial<typeof protocol.$inferInsert>,
  typed = true,
): Promise<void> {
  const typeId = typed ? randomUUID() : null;
  const eventId = randomUUID();
  const name = `ישיבות ${typeId}`;
  if (typeId) await db.insert(eventType).values({ id: typeId, municipalityId: cityA, name, nameKey: name, requiresProtocol: true });
  await db.insert(event).values({
    id: eventId, municipalityId: cityA, academicYearId: yearA, typeId, title: 'ישיבה', startsAt: new Date('2026-10-01T16:00:00Z'),
  });
  await db.insert(protocol).values({ municipalityId: cityA, eventId, title: 'פרוטוקול', heldOn: '2026-10-01', fileId, ...values });
}

/** `notFound()` in a route handler throws; Next answers 404. */
async function download(fileId: string, method: 'GET' | 'HEAD' = 'GET'): Promise<Response> {
  const headers: Record<string, string> = state.token ? { cookie: `admin_session=${state.token}` } : {};
  if (state.client) headers['x-forwarded-for'] = state.client;
  const request = new NextRequest(`http://localhost/files/${encodeURIComponent(fileId)}`, { method, headers });
  // Without its own HEAD export, Next answers HEAD with the GET handler.
  const handlers = route as unknown as Record<string, typeof route.GET | undefined>;
  const handler = (method === 'HEAD' && handlers.HEAD) || route.GET;
  try {
    return await handler(request, { params: Promise.resolve({ fileId }) } as never);
  } catch (error) {
    if (String((error as { digest?: string }).digest).includes('404')) return new Response(null, { status: 404 });
    throw error;
  }
}

function signIn(nowMs = Date.now()): void {
  const config = readAdminConfig(process.env);
  if (!config) throw new Error('The test admin configuration was refused');
  state.token = createSessionToken(config, nowMs);
}

async function expectHiddenFromVisitors(fileId: string): Promise<void> {
  const forged = [undefined, `${Date.now() + SESSION_MS}.${'A'.repeat(43)}`];
  for (const token of forged) {
    state.token = token;
    const response = await download(fileId);
    expect(response.status).toBe(404);
    expect(response.headers.get('content-disposition')).toBeNull();
    expect(await response.text()).not.toContain('synthetic');
  }
  signIn(Date.now() - SESSION_MS - 1);
  expect((await download(fileId)).status).toBe(404);
  state.token = undefined;
}

async function expectServed(fileId: string): Promise<void> {
  const response = await download(fileId);
  expect(response.status).toBe(200);
  expect(await response.text()).toBe(BODY);
}

describe('GET /files/<fileId>', () => {
  it('serves a visible file as an attachment with safe headers', async () => {
    const fileId = await upload();
    await item([fileId]);
    const response = await download(fileId);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('application/pdf');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('cache-control')).toBe('no-store');
    const disposition = response.headers.get('content-disposition') ?? '';
    expect(disposition).toMatch(/^attachment\b/);
    expect(decodeURIComponent(/filename\*=UTF-8''([^;]+)/i.exec(disposition)?.[1] ?? '')).toBe(NAME);
    expect(await response.text()).toBe(BODY);
  });

  it('serves a visible item saved without a category', async () => {
    const fileId = await upload();
    await item([fileId], { categoryId: null });
    await expectServed(fileId);
  });

  it.each([
    ['hidden', { visible: false }],
    ['archived', { status: 'archived' as const }],
  ])('a %s item is not found for visitors and served to the admin', async (_case, values) => {
    const fileId = await upload();
    await item([fileId], values);
    await expectHiddenFromVisitors(fileId);
    signIn();
    await expectServed(fileId);
  });

  it('serves visitors only the current version; the admin any version', async () => {
    const old = await upload();
    const current = await upload();
    await item([old, current]);
    await expectServed(current);
    await expectHiddenFromVisitors(old);
    signIn();
    await expectServed(old);
  });

  it('an uploaded file that nothing points to is not public', async () => {
    const fileId = await upload();
    await expectHiddenFromVisitors(fileId);
    signIn();
    await expectServed(fileId);
  });

  it("another municipality's file is not found, even for the admin", async () => {
    const fileId = await upload(cityB);
    await item([fileId], { municipalityId: cityB, categoryId: categoryB });
    await expectHiddenFromVisitors(fileId);
    signIn();
    expect((await download(fileId)).status).toBe(404);
  });

  it('answers an unknown or malformed id like a hidden one', async () => {
    for (const id of [randomUUID(), 'not-a-uuid', '', "' OR '1'='1", '..%2F..%2Fetc']) {
      expect((await download(id)).status, id).toBe(404);
      signIn();
      expect((await download(id)).status, id).toBe(404);
      state.token = undefined;
    }
  });

  it('serves the file of a visible active protocol', async () => {
    const fileId = await upload();
    await meetingProtocol(fileId, { visible: true });
    await expectServed(fileId);
  });

  it.each([
    ['hidden', { visible: false }],
    ['archived', { visible: true, status: 'archived' as const }],
  ])('the file of a %s protocol is for the admin only', async (_case, values) => {
    const fileId = await upload();
    await meetingProtocol(fileId, values);
    await expectHiddenFromVisitors(fileId);
    signIn();
    await expectServed(fileId);
  });

  it('serves the file of a visible protocol of an event without a type', async () => {
    const fileId = await upload();
    await meetingProtocol(fileId, { visible: true }, false);
    await expectServed(fileId);
  });

  it('keeps the file of a hidden protocol of an event without a type to the admin', async () => {
    const fileId = await upload();
    await meetingProtocol(fileId, { visible: false }, false);
    await expectHiddenFromVisitors(fileId);
    signIn();
    await expectServed(fileId);
  });
});

describe('GET /files/<fileId>: streaming and HEAD', () => {
  it('streams the blob and takes Content-Length from the stored size', async () => {
    const fileId = await upload();
    await item([fileId]);
    state.opened = [];
    const response = await download(fileId);
    expect(response.headers.get('content-length')).toBe(String(Buffer.byteLength(BODY)));
    expect(await response.text()).toBe(BODY);
    expect(state.opened).toEqual(['stream']);
  });

  it('answers HEAD with the same headers and no body, without opening the blob', async () => {
    const fileId = await upload();
    await item([fileId]);
    state.opened = [];
    const response = await download(fileId, 'HEAD');
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('application/pdf');
    expect(response.headers.get('content-length')).toBe(String(Buffer.byteLength(BODY)));
    expect(response.headers.get('content-disposition')).toMatch(/^attachment\b/);
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.text()).toBe('');
    expect(state.opened).toEqual([]);
  });

  it('answers HEAD for a hidden file as not found to a visitor', async () => {
    const fileId = await upload();
    await item([fileId], { visible: false });
    state.opened = [];
    const response = await download(fileId, 'HEAD');
    expect(response.status).toBe(404);
    expect(response.headers.get('content-disposition')).toBeNull();
    expect(state.opened).toEqual([]);
  });
});

describe('GET /files/<fileId>: the visitor download limit', () => {
  const T0 = Date.parse('2026-10-01T10:00:00Z');
  const MIN = 60_000;

  async function publicFile(): Promise<string> {
    const fileId = await upload();
    await item([fileId]);
    return fileId;
  }

  /** The statuses of `calls` downloads, each body drained. */
  async function statuses(fileId: string, calls: number): Promise<number[]> {
    const seen: number[] = [];
    for (let i = 0; i < calls; i += 1) {
      const response = await download(fileId);
      await response.arrayBuffer();
      seen.push(response.status);
    }
    return seen;
  }

  const ok = (count: number) => Array.from({ length: count }, () => 200);

  it('allows 60 downloads per client in 10 minutes, then 429 without the file', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(T0);
    // The write limit's setting does not move this one.
    vi.stubEnv('RATE_LIMIT_MAX_WRITES', '1000');
    const fileId = await publicFile();
    state.client = '203.0.113.7';
    expect(await statuses(fileId, 60)).toEqual(ok(60));

    state.opened = [];
    const refused = await download(fileId);
    expect(refused.status).toBe(429);
    expect(await refused.text()).not.toContain('synthetic');
    expect(state.opened).toEqual([]);

    vi.setSystemTime(T0 + 9 * MIN);
    expect(await statuses(fileId, 1)).toEqual([429]);

    state.client = '203.0.113.8';
    expect(await statuses(fileId, 1)).toEqual([200]);

    state.client = '203.0.113.7';
    vi.setSystemTime(T0 + 10 * MIN + 1);
    expect(await statuses(fileId, 1)).toEqual([200]);
  });

  it('does not limit the admin, even from a client that is over the limit', async () => {
    const fileId = await publicFile();
    state.client = '203.0.113.9';
    expect(await statuses(fileId, 61)).toEqual([...ok(60), 429]);
    signIn();
    expect(await statuses(fileId, 70)).toEqual(ok(70));
  });
});
