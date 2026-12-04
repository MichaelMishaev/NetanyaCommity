import { asc, eq } from 'drizzle-orm';
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/admin/protocols/upload/route';
import { academicYear, auditLog, event, eventType, municipality, protocol, protocolRevision, storedFile } from '@/db/schema';
import { nameKey } from '@/lib/name-key';
import { getPublicProtocol, listPublicProtocols } from '@/server/protocols';
import { getTestDb, resetDb } from '@/test/db';
import { readAdminConfig } from '../config';
import { createSessionToken } from '../session';
import { saveProtocol } from './service';

/**
 * D-039 through the upload route: the form's one checkbox publishes only when it arrives as `visible=true`, and a
 * form without it hides. Every event of the municipality may have a protocol. Synthetic data only.
 */

const { state } = vi.hoisted(() => ({ state: { token: '' } }));

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));
vi.mock('next/headers', () => ({
  headers: async () => new Headers({ 'x-forwarded-for': '203.0.113.83' }),
  cookies: async () => ({
    get: (name: string) => (name === 'admin_session' ? { name, value: state.token } : undefined),
    set: () => {},
  }),
}));
vi.mock('next/navigation', () => ({
  redirect: (url: string): never => {
    throw new Error(`REDIRECT ${url}`);
  },
  notFound: (): never => {
    throw new Error('NOT_FOUND');
  },
  unstable_rethrow: () => {},
}));
vi.mock('@/db/client', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/db/client')>();
  const { getTestDb: testDb } = await import('@/test/db');
  return { ...original, getDb: () => testDb() };
});
vi.mock('@/server/municipality', () => ({
  resolveMunicipality: async () => ({ id: '76000000-0000-4000-8000-000000000001', slug: 'visibility-a', name: 'עיר א' }),
}));

const PASSWORD_HASH =
  'scrypt:tETC3giIK8ED_BBYQw9LHQ:OKUfobuasJ7XXa-lb5uKr0M4ruX4ZlpxS_wbnzOZskU3Z2yWXHNWBQDdll1nfx5hUE8LIc7uu4KiAVFqnXixlQ';
const SESSION_SECRET = 'synthetic-session-secret-for-tests-0001';
const ORIGIN = 'http://localhost:4310';
const db = getTestDb();

const cityA = '76000000-0000-4000-8000-000000000001';
const cityB = '76000000-0000-4000-8000-000000000002';
const yearA = '76000000-0000-4000-8000-000000000011';
const yearB = '76000000-0000-4000-8000-000000000012';
const typeOne = '76000000-0000-4000-8000-000000000041';
const typeTwo = '76000000-0000-4000-8000-000000000042';
const foreignType = '76000000-0000-4000-8000-000000000043';
const held = '76000000-0000-4000-8000-000000000051';
const otherType = '76000000-0000-4000-8000-000000000052';
const coming = '76000000-0000-4000-8000-000000000053';
const foreign = '76000000-0000-4000-8000-000000000054';
const untyped = '76000000-0000-4000-8000-000000000055';
const UNKNOWN = '76000000-0000-4000-8000-0000000000ff';
const BODY = 'SECRET-PROTOCOL-TEXT';

beforeEach(async () => {
  vi.stubEnv('ADMIN_PASSWORD_HASH', PASSWORD_HASH);
  vi.stubEnv('ADMIN_SESSION_SECRET', SESSION_SECRET);
  const config = readAdminConfig(process.env);
  if (!config) throw new Error('The test admin configuration was refused');
  state.token = createSessionToken(config, Date.now());

  await resetDb(db);
  await db.insert(municipality).values([
    { id: cityA, slug: 'visibility-a', name: 'עיר א' },
    { id: cityB, slug: 'visibility-b', name: 'עיר ב' },
  ]);
  const dates = { startsOn: '2026-09-01', endsOn: '2027-08-31', isCurrent: true };
  await db.insert(academicYear).values([
    { id: yearA, municipalityId: cityA, label: 'שנה א', ...dates },
    { id: yearB, municipalityId: cityB, label: 'שנה ב', ...dates },
  ]);
  const type = (id: string, municipalityId: string, name: string) => ({ id, municipalityId, name, nameKey: nameKey(name) });
  await db.insert(eventType).values([
    type(typeOne, cityA, 'ישיבות לבדיקה'),
    type(typeTwo, cityA, 'ימים פתוחים לבדיקה'),
    type(foreignType, cityB, 'סוג של עיר ב'),
  ]);
  const at = (id: string, startsAt: string, values: Partial<typeof event.$inferInsert> = {}) => ({
    id,
    municipalityId: cityA,
    academicYearId: yearA,
    typeId: typeOne,
    title: `אירוע ${id.slice(-2)}`,
    startsAt: new Date(startsAt),
    ...values,
  });
  await db.insert(event).values([
    at(held, '2026-11-10T16:00:00Z'),
    at(otherType, '2026-11-11T16:00:00Z', { typeId: typeTwo }),
    at(untyped, '2026-11-12T16:00:00Z', { typeId: null }),
    at(coming, '2098-01-10T16:00:00Z', { typeId: typeTwo }),
    at(foreign, '2026-11-10T16:00:00Z', { municipalityId: cityB, academicYearId: yearB, typeId: foreignType }),
  ]);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

const snapshot = async () => ({
  protocols: await db.select().from(protocol).orderBy(asc(protocol.id)),
  revisions: await db.select().from(protocolRevision).orderBy(asc(protocolRevision.revision)),
  audits: await db.select().from(auditLog).orderBy(asc(auditLog.createdAt), asc(auditLog.id)),
});

async function row(eventId: string) {
  const [found] = await db.select().from(protocol).where(eq(protocol.eventId, eventId));
  if (!found) throw new Error(`No protocol for ${eventId}`);
  return found;
}

/** The multipart form as sent: only the fields given, so `visible` is absent unless a test names it. */
async function post(fields: Record<string, string>): Promise<Response> {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  const encoded = new Response(data);
  const bytes = await encoded.arrayBuffer();
  return POST(
    new NextRequest(`${ORIGIN}/admin/protocols/upload`, {
      method: 'POST',
      body: bytes,
      headers: {
        'content-type': encoded.headers.get('content-type') ?? '',
        'content-length': String(bytes.byteLength),
        origin: ORIGIN,
        host: 'localhost:4310',
        cookie: `admin_session=${state.token}`,
      },
    }),
  );
}

function expectSaved(response: Response, eventId: string, version: number) {
  expect(response.status).toBe(303);
  expect(response.headers.get('location')).toBe(`/admin/protocols/${eventId}?saved=${version}`);
}

async function expectNotPublic(eventId: string) {
  const { id } = await row(eventId);
  expect(await listPublicProtocols(db, cityA)).toEqual([]);
  expect(await getPublicProtocol(db, cityA, id)).toBeNull();
  expect(await getPublicProtocol(db, cityA, eventId)).toBeNull();
}

async function publish(eventId = held, fileId: string | null = null) {
  expect(await saveProtocol(db, cityA, eventId, { body: BODY, visible: true, fileId }, null)).toMatchObject({ ok: true });
  const { id } = await row(eventId);
  expect(await getPublicProtocol(db, cityA, id)).not.toBeNull();
  return id;
}

const EVENTS: [string, string][] = [
  ['a past event', held],
  ['a past event of another type', otherType],
  ['a past event without a type', untyped],
  ['a coming event', coming],
];

describe.each(EVENTS)('%s', (_case, eventId) => {
  it('saved without the checkbox is hidden', async () => {
    expectSaved(await post({ eventId, body: BODY, version: '' }), eventId, 1);
    expect(await row(eventId)).toMatchObject({ visible: false, status: 'active', body: BODY });
    await expectNotPublic(eventId);
  });

  it('is published by visible=true, and hidden again by a form without it', async () => {
    expectSaved(await post({ eventId, body: BODY, version: '', visible: 'true' }), eventId, 1);
    const { id } = await row(eventId);
    expect((await listPublicProtocols(db, cityA)).map((entry) => entry.id)).toEqual([id]);
    expect(await getPublicProtocol(db, cityA, id)).toMatchObject({ eventId, body: BODY });

    // Nothing else changes: the missing checkbox alone is the change.
    expectSaved(await post({ eventId, body: BODY, version: '1' }), eventId, 2);
    expect(await row(eventId)).toMatchObject({ visible: false, version: 2 });
    await expectNotPublic(eventId);
  });
});

describe('visibility fails closed', () => {
  it('records the un-publishing as a revision and an audit row without the text', async () => {
    const id = await publish();
    expectSaved(await post({ eventId: held, body: BODY, version: '1' }), held, 2);
    const { revisions, audits } = await snapshot();
    expect(revisions.map((entry) => entry.visible)).toEqual([true, false]);
    expect(audits).toHaveLength(2);
    expect(audits.find((entry) => entry.action === 'protocol.update')).toMatchObject({
      municipalityId: cityA,
      targetType: 'protocol',
      targetId: id,
      before: { visible: true },
      after: { visible: false },
    });
    expect(JSON.stringify(audits)).not.toContain(BODY);
  });

  it.each(['false', 'on', '1', 'TRUE', ' true', ''])('hides for visible=%j: only "true" publishes', async (visible) => {
    await publish();
    expectSaved(await post({ eventId: held, body: BODY, version: '1', visible }), held, 2);
    await expectNotPublic(held);
  });

  it('hides a protocol that is only a file, and keeps the file', async () => {
    const [file] = await db
      .insert(storedFile)
      .values({
        municipalityId: cityA,
        storageKey: 'test/visibility-file',
        originalName: 'קובץ לבדיקה.pdf',
        contentType: 'application/pdf',
        size: 10,
        sha256: 'c'.repeat(64),
      })
      .returning({ id: storedFile.id });
    if (!file) throw new Error('file insert returned no row');
    expect(await saveProtocol(db, cityA, held, { body: null, visible: true, fileId: file.id }, null)).toMatchObject({
      ok: true,
    });
    expectSaved(await post({ eventId: held, body: '', version: '1' }), held, 2);
    expect(await row(held)).toMatchObject({ visible: false, fileId: file.id });
    await expectNotPublic(held);
  });

  it.each<[string, Record<string, string>, string]>([
    ['a stale version', { body: BODY, version: '7' }, 'conflict'],
    ['an emptied text', { body: '', version: '1' }, 'required'],
  ])('a refused save (%s) changes nothing, the visibility included', async (_case, fields, error) => {
    const id = await publish();
    const before = await snapshot();
    const response = await post({ eventId: held, ...fields });
    expect(response.headers.get('location')).toBe(`/admin/protocols/${held}?error=${error}`);
    expect(await snapshot()).toEqual(before);
    expect(await getPublicProtocol(db, cityA, id)).not.toBeNull();
  });

  it('still refuses a save for a cancelled event of any type', async () => {
    await db.update(event).set({ status: 'cancelled' }).where(eq(event.id, otherType));
    const before = await snapshot();
    const response = await post({ eventId: otherType, body: BODY, version: '', visible: 'true' });
    expect(response.headers.get('location')).toBe(`/admin/protocols/${otherType}?error=cancelled`);
    expect(await snapshot()).toEqual(before);
  });
});

describe('municipality isolation through the route', () => {
  it("cannot create, publish or hide another municipality's protocol", async () => {
    const before = await snapshot();
    for (const eventId of [foreign, UNKNOWN, 'not-a-uuid']) {
      expect((await post({ eventId, body: BODY, version: '', visible: 'true' })).status, eventId).toBe(404);
    }
    expect(await snapshot()).toEqual(before);

    expect(await saveProtocol(db, cityB, foreign, { body: BODY, visible: true }, null)).toMatchObject({ ok: true });
    const published = await snapshot();
    // Without the checkbox this would hide it, were the event ours.
    expect((await post({ eventId: foreign, body: BODY, version: '1' })).status).toBe(404);
    expect((await post({ eventId: foreign, body: 'אחר', version: '1', visible: 'true' })).status).toBe(404);
    expect(await snapshot()).toEqual(published);
    expect(await listPublicProtocols(db, cityB)).toHaveLength(1);
    expect(await listPublicProtocols(db, cityA)).toEqual([]);
  });

  it('takes no municipality from the form', async () => {
    const before = await snapshot();
    const response = await post({ eventId: foreign, municipalityId: cityB, body: BODY, version: '' });
    expect(response.status).toBe(404);
    expect(await snapshot()).toEqual(before);
  });
});
