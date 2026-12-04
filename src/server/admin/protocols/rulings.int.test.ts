import { inspect } from 'node:util';
import { asc, eq, sql } from 'drizzle-orm';
import type { ReactNode } from 'react';
import { prerender } from 'react-dom/static';
import { NextRequest } from 'next/server';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AdminProtocolPage from '@/app/admin/protocols/[eventId]/page';
import AdminProtocolsPage from '@/app/admin/protocols/page';
import { POST } from '@/app/admin/protocols/upload/route';
import { ProtocolForm } from '@/components/protocols/ProtocolForm';
import { academicYear, auditLog, event, eventType, municipality, protocol, protocolRevision } from '@/db/schema';
import { nameKey } from '@/lib/name-key';
import { protocols } from '@/locales/he/protocols';
import { listPublicEvents } from '@/server/events';
import { getTestDb, resetDb } from '@/test/db';
import { readAdminConfig } from '../config';
import { createSessionToken } from '../session';
import { setProtocolArchivedAction } from './actions';
import { listMeetings, saveProtocol, setProtocolArchived } from './service';

// The rulings after review in docs/superpowers/plans/2026-12-03-library-and-protocols.md. Synthetic data only.
const { state } = vi.hoisted(() => ({ state: { token: '' } }));
const cityA = '75000000-0000-4000-8000-000000000001';

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));
vi.mock('next/headers', () => ({
  headers: async () => new Headers({ 'x-forwarded-for': '203.0.113.82' }),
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
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
  usePathname: () => '/admin/protocols',
  useSearchParams: () => new URLSearchParams(),
  unstable_rethrow: (error: unknown) => {
    if (error instanceof Error && /^(REDIRECT|NOT_FOUND)/.test(error.message)) throw error;
  },
}));
vi.mock('@/db/client', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/db/client')>();
  const { getTestDb: testDb } = await import('@/test/db');
  return { ...original, getDb: () => testDb() };
});
vi.mock('@/server/municipality', () => ({
  resolveMunicipality: async () => ({ id: '75000000-0000-4000-8000-000000000001', slug: 'rulings', name: 'עיר בדיקה' }),
}));

const PASSWORD_HASH =
  'scrypt:tETC3giIK8ED_BBYQw9LHQ:OKUfobuasJ7XXa-lb5uKr0M4ruX4ZlpxS_wbnzOZskU3Z2yWXHNWBQDdll1nfx5hUE8LIc7uu4KiAVFqnXixlQ';
const SESSION_SECRET = 'synthetic-session-secret-for-tests-0001';
const ORIGIN = 'http://localhost:4310';
const db = getTestDb();

const current = '75000000-0000-4000-8000-000000000011';
const past = '75000000-0000-4000-8000-000000000012';
const meetings = '75000000-0000-4000-8000-000000000041';
const openDays = '75000000-0000-4000-8000-000000000042';
const uuid = (n: number) => `75000000-0000-4000-8000-${String(100 + n).padStart(12, '0')}`;
const held = uuid(1);
/** 12:00 in Israel on 2026-12-03. */
const NOW = new Date('2026-12-03T10:00:00Z');
const BODY = 'SECRET-PROTOCOL-TEXT';

beforeEach(async () => {
  vi.stubEnv('ADMIN_PASSWORD_HASH', PASSWORD_HASH);
  vi.stubEnv('ADMIN_SESSION_SECRET', SESSION_SECRET);
  const config = readAdminConfig(process.env);
  if (!config) throw new Error('The test admin configuration was refused');
  state.token = createSessionToken(config, Date.now());

  await resetDb(db);
  await db.insert(municipality).values({ id: cityA, slug: 'rulings', name: 'עיר בדיקה' });
  await db.insert(academicYear).values([
    {
      id: current,
      municipalityId: cityA,
      label: 'שנה-נוכחית-לבדיקה',
      startsOn: '2026-09-01',
      endsOn: '2027-08-31',
      isCurrent: true,
    },
    { id: past, municipalityId: cityA, label: 'שנה-קודמת-לבדיקה', startsOn: '2025-09-01', endsOn: '2026-08-31' },
  ]);
  await db.insert(eventType).values([
    { id: meetings, municipalityId: cityA, name: 'ישיבות', nameKey: nameKey('ישיבות') },
    { id: openDays, municipalityId: cityA, name: 'ימים פתוחים', nameKey: nameKey('ימים פתוחים') },
  ]);
  await seedEvent(1, '2026-11-10T16:00:00Z');
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

async function seedEvent(n: number, startsAt: string, values: Partial<typeof event.$inferInsert> = {}) {
  await db.insert(event).values({
    id: uuid(n),
    municipalityId: cityA,
    academicYearId: current,
    typeId: meetings,
    title: `ישיבה-${n}-לבדיקה`,
    startsAt: new Date(startsAt),
    ...values,
  });
}

const snapshot = async () => ({
  protocols: await db.select().from(protocol),
  revisions: await db.select().from(protocolRevision).orderBy(asc(protocolRevision.revision)),
  audits: await db.select().from(auditLog).orderBy(asc(auditLog.createdAt), asc(auditLog.id)),
});

const save = (body: string, version: number | null) =>
  saveProtocol(db, cityA, held, { body, visible: false }, version);

/** The page's HTML, async server components included. */
async function html(node: ReactNode): Promise<string> {
  const { prelude } = await prerender(node);
  return new Response(prelude).text();
}

describe('ruling 1: after a conflict the page says what is stored', () => {
  it.each<[boolean, string, string]>([
    [false, 'כרגע: לא גלוי', 'כרגע: גלוי לכולם'],
    [true, 'כרגע: גלוי לכולם', 'כרגע: לא גלוי'],
  ])('visible=%s', async (visible, said, notSaid) => {
    await saveProtocol(db, cityA, held, { body: 'טקסט', visible }, null);
    const page = await html(
      await AdminProtocolPage({
        params: Promise.resolve({ eventId: held }),
        searchParams: Promise.resolve({ error: 'conflict' }),
      }),
    );
    expect(page).toContain(said);
    expect(page).not.toContain(notSaid);
  });
});

describe('ruling 2: only a successful save says saved=<new version>', () => {
  async function post(fields: Record<string, string>): Promise<URL> {
    const data = new FormData();
    for (const [name, value] of Object.entries({ eventId: held, visible: 'false', ...fields })) data.set(name, value);
    const encoded = new Response(data);
    const bytes = await encoded.arrayBuffer();
    const response = await POST(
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
    expect(response.status).toBe(303);
    return new URL(response.headers.get('location') ?? '', ORIGIN);
  }

  it('redirects a create and an update to the version just written', async () => {
    for (const [body, version, written] of [
      ['טקסט ראשון', '', '1'],
      ['טקסט שני', '1', '2'],
    ] as const) {
      const location = await post({ body, version });
      expect(location.pathname).toBe(`/admin/protocols/${held}`);
      expect(location.searchParams.get('saved')).toBe(written);
      expect(location.searchParams.has('error')).toBe(false);
    }
  });

  it('puts no saved on a refused save', async () => {
    await save('טקסט ראשון', null);
    for (const fields of [
      { body: 'טקסט מיושן', version: '7' },
      { body: '', version: '1' },
    ]) {
      const location = await post(fields);
      expect(location.pathname).toBe(`/admin/protocols/${held}`);
      expect(location.searchParams.has('error')).toBe(true);
      expect(location.searchParams.has('saved')).toBe(false);
    }
    expect((await snapshot()).revisions).toHaveLength(1);
  });
});

describe('ruling 3: earlier years that have a protocol or lack one', () => {
  beforeEach(async () => {
    const lastYear = { academicYearId: past };
    await seedEvent(2, '2026-03-10T16:00:00Z', lastYear); // lacks one
    await seedEvent(3, '2026-03-11T16:00:00Z', lastYear); // has one
    await seedEvent(4, '2026-03-12T16:00:00Z', { ...lastYear, status: 'cancelled' }); // neither
    await seedEvent(5, '2026-03-13T16:00:00Z', { ...lastYear, typeId: openDays }); // another type, lacks one too (D-039)
    await db.insert(protocol).values({ municipalityId: cityA, eventId: uuid(3), body: 'תוכן' });
  });

  it('lists them with the year of each', async () => {
    const entries = await listMeetings(db, cityA, NOW);
    const labels = entries.map((entry) => entry.yearLabel);
    expect(labels.sort()).toEqual([
      'שנה-נוכחית-לבדיקה',
      'שנה-קודמת-לבדיקה',
      'שנה-קודמת-לבדיקה',
      'שנה-קודמת-לבדיקה',
    ]);
    const text = JSON.stringify(entries);
    for (const n of [1, 2, 3, 5]) expect(text).toContain(uuid(n));
    expect(text).not.toContain(uuid(4));
  });

  it('groups the admin list by year, the current one first', async () => {
    const whole = await html(await AdminProtocolsPage({ searchParams: Promise.resolve({}) }));
    // The "new protocol" chooser (D-044) names events again above the groups, so it is cut out first.
    const choosers = whole.match(/<details[\s>][\s\S]*?<\/details>/g) ?? [];
    expect(choosers).toHaveLength(1);
    const [chooser = ''] = choosers;
    expect(chooser).toContain(protocols.admin.newProtocol);
    const page = whole.replace(chooser, '');
    /** Where the needle stands in the grouped list. It must stand there exactly once. */
    const at = (needle: string) => {
      expect(page.split(needle), needle).toHaveLength(2);
      return page.indexOf(needle);
    };
    expect(at('שנה-נוכחית-לבדיקה')).toBeLessThan(at('ישיבה-1-לבדיקה'));
    expect(at('ישיבה-1-לבדיקה')).toBeLessThan(at('שנה-קודמת-לבדיקה'));
    expect(at('שנה-קודמת-לבדיקה')).toBeLessThan(at('ישיבה-2-לבדיקה'));
    expect(at('שנה-קודמת-לבדיקה')).toBeLessThan(at('ישיבה-3-לבדיקה'));
    expect(at('שנה-קודמת-לבדיקה')).toBeLessThan(at('ישיבה-5-לבדיקה'));
    // One heading for each year, not a label on every row.
    for (const year of ['שנה-נוכחית-לבדיקה', 'שנה-קודמת-לבדיקה']) {
      expect(page.split(`${year}</h`), year).toHaveLength(2);
    }
  });
});

describe('ruling 4: the shown version', () => {
  const archive = (archived: boolean, version?: number) =>
    setProtocolArchived(db, cityA, held, archived, version);

  beforeEach(async () => {
    await save('טקסט ראשון', null);
    await save('טקסט שני', 1);
  });

  it.each<[string, boolean]>([
    ['archive', true],
    ['restore', false],
  ])('a stale %s changes nothing', async (_name, archived) => {
    if (!archived) await archive(true, 2);
    const before = await snapshot();
    expect(await archive(archived, 1)).toMatchObject({ ok: false, reason: 'conflict' });
    expect(await snapshot()).toEqual(before);
  });

  it('archives and restores from the version shown', async () => {
    expect(await archive(true, 2)).toMatchObject({ ok: true, changed: true });
    expect(await archive(false, 3)).toMatchObject({ ok: true, changed: true });
  });

  it.each(['true', 'false'])('the action with archived=%s returns a stale page with error=conflict', async (archived) => {
    if (archived === 'false') await archive(true);
    const before = await snapshot();
    const data = new FormData();
    data.set('eventId', held);
    data.set('archived', archived);
    data.set('version', '1');
    const action = setProtocolArchivedAction as unknown as (...args: unknown[]) => Promise<unknown>;
    await expect(action(data, data)).rejects.toThrow(
      new RegExp(`^REDIRECT /admin/protocols/${held}\\?(.*&)?error=conflict`),
    );
    expect(await snapshot()).toEqual(before);
  });

  /** The keys on the path from the page's root to its ProtocolForm. */
  async function formKeys(): Promise<string[]> {
    const tree = await AdminProtocolPage({
      params: Promise.resolve({ eventId: held }),
      searchParams: Promise.resolve({}),
    });
    const find = (node: unknown, keys: string[]): string[] | null => {
      if (Array.isArray(node)) {
        for (const child of node) {
          const found = find(child, keys);
          if (found) return found;
        }
        return null;
      }
      if (typeof node !== 'object' || node === null || !('props' in node)) return null;
      const element = node as { type: unknown; key: string | null; props: { children?: unknown } };
      const path = element.key === null ? keys : [...keys, element.key];
      return element.type === ProtocolForm ? path : find(element.props.children, path);
    };
    const keys = find(tree, []);
    if (!keys) throw new Error('The page holds no ProtocolForm');
    return keys;
  }

  it('keys the form by the stored version, so a newer one remounts it', async () => {
    const before = await formKeys();
    expect(await formKeys()).toEqual(before);
    await save('טקסט שלישי', 2);
    expect(await formKeys()).not.toEqual(before);
  });
});

describe('ruling 5: missing follows the public calendar', () => {
  // D-040: an event is past once its day in Israel is over. An end time left from before says nothing.
  it('flags exactly the events the calendar calls past', async () => {
    const cases: [string, string, string | null, boolean][] = [
      ['today, with an old end already over', '2026-12-03T08:00:00Z', '2026-12-03T09:00:00Z', false],
      ['still going on', '2026-12-03T09:00:00Z', '2026-12-03T11:00:00Z', false],
      ['yesterday, with an old end still ahead', '2026-12-02T16:00:00Z', '2026-12-04T16:00:00Z', true],
      ['no end, earlier today', '2026-12-03T07:00:00Z', null, false],
      // 00:30 on 12-03 in Israel, still 12-02 in UTC.
      ['no end, just after Israel midnight', '2026-12-02T22:30:00Z', null, false],
      ['no end, yesterday in Israel', '2026-12-02T21:30:00Z', null, true],
    ];
    for (const [index, [, start, end]] of cases.entries()) {
      await seedEvent(10 + index, start, { endsAt: end === null ? null : new Date(end) });
    }
    const entries = (await listMeetings(db, cityA, NOW)) as unknown as {
      id?: string;
      eventId?: string;
      missing: boolean;
    }[];
    const calendar = await listPublicEvents(db, cityA, NOW);
    for (const [index, [label, , , missing]] of cases.entries()) {
      const id = uuid(10 + index);
      expect(entries.find((entry) => (entry.eventId ?? entry.id) === id)?.missing, label).toBe(missing);
      expect(calendar.find((entry) => entry.id === id)?.past, label).toBe(missing);
    }
  });
});

describe('ruling 6: a failure never shows the protocol text', () => {
  async function dropBlocker(): Promise<void> {
    await db.execute(sql`DROP TRIGGER IF EXISTS test_block_revision ON protocol_revision`);
    await db.execute(sql`DROP FUNCTION IF EXISTS test_block_revision()`);
  }

  afterAll(dropBlocker);

  /** Runs a write that the database refuses, and gives everything it threw or printed. */
  async function failing(write: () => Promise<unknown>): Promise<{ thrown: unknown; output: string }> {
    const printed: unknown[] = [];
    for (const method of ['log', 'info', 'warn', 'error', 'debug'] as const) {
      vi.spyOn(console, method).mockImplementation((...args) => void printed.push(...args));
    }
    for (const stream of [process.stdout, process.stderr]) {
      vi.spyOn(stream, 'write').mockImplementation((chunk) => (printed.push(String(chunk)), true));
    }
    await db.execute(sql`
      CREATE FUNCTION test_block_revision() RETURNS trigger LANGUAGE plpgsql
      AS $$ BEGIN RAISE EXCEPTION 'revision blocked by the test'; END $$
    `);
    await db.execute(
      sql`CREATE TRIGGER test_block_revision BEFORE INSERT ON protocol_revision FOR EACH ROW EXECUTE FUNCTION test_block_revision()`,
    );
    let thrown: unknown;
    try {
      thrown = await write().then(
        () => undefined,
        (error: unknown) => error,
      );
    } finally {
      await dropBlocker();
      vi.restoreAllMocks();
    }
    return { thrown, output: inspect([thrown, ...printed], { depth: 8, maxStringLength: null }) };
  }

  it.each<[string, boolean]>([
    ['archive', true],
    ['restore', false],
  ])('a failed %s, from the service and from the action', async (_name, archived) => {
    await save(BODY, null);
    if (!archived) await setProtocolArchived(db, cityA, held, true);
    const version = archived ? 1 : 2;
    const before = await snapshot();

    const service = await failing(() => setProtocolArchived(db, cityA, held, archived, version));
    expect(service.output).not.toContain(BODY);

    const data = new FormData();
    data.set('eventId', held);
    data.set('archived', String(archived));
    data.set('version', String(version));
    const action = setProtocolArchivedAction as unknown as (...args: unknown[]) => Promise<unknown>;
    const acted = await failing(() => action(data, data));
    expect(acted.output).not.toContain(BODY);

    expect(await snapshot()).toEqual(before);
    const [row] = await db.select().from(protocol).where(eq(protocol.eventId, held));
    expect(row?.status).toBe(archived ? 'active' : 'archived');
  });
});
