import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readAdminConfig } from '../config';
import { createSessionToken, SESSION_MS } from '../session';
import * as actions from './actions';
import { addEventAction, cancelEventAction, updateEventAction } from './actions';

const { state, service, revalidatePath, dbTouches } = vi.hoisted(() => ({
  state: { token: undefined as string | undefined, redirects: [] as string[] },
  service: {
    listAdminEvents: vi.fn(),
    getAdminEvent: vi.fn(),
    addEvent: vi.fn(),
    updateEvent: vi.fn(),
    setEventCancelled: vi.fn(),
  },
  revalidatePath: vi.fn(),
  dbTouches: [] as string[],
}));

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath, revalidateTag: vi.fn() }));
vi.mock('next/headers', () => ({
  headers: async () => new Headers({ 'x-forwarded-for': '203.0.113.79' }),
  cookies: async () => ({
    get: (name: string) => (name === 'admin_session' && state.token !== undefined ? { name, value: state.token } : undefined),
    set: () => {},
  }),
}));
vi.mock('next/navigation', () => {
  const control = (message: string): never => {
    throw new Error(message);
  };
  return {
    redirect: (url: string): never => {
      state.redirects.push(url);
      return control(`REDIRECT ${url}`);
    },
    notFound: () => control('NOT_FOUND'),
    unstable_rethrow: (error: unknown) => {
      if (error instanceof Error && /^(REDIRECT|NOT_FOUND)/.test(error.message)) throw error;
    },
  };
});
/** A database that records any use of it and does nothing else. */
vi.mock('@/db/client', () => ({
  getDb: () =>
    new Proxy(
      {},
      {
        get: (_target, key) => {
          const uses = ['select', 'selectDistinct', 'insert', 'update', 'delete', 'transaction', 'execute', 'query', 'with', '$count'];
          if (typeof key !== 'string' || !uses.includes(key)) return undefined;
          dbTouches.push(key);
          throw new Error(`The database was used: ${key}`);
        },
      },
    ),
}));
vi.mock('../../municipality', () => ({
  resolveMunicipality: async () => ({ id: 'city-from-server', slug: 'test', name: 'עיר בדיקה' }),
}));
vi.mock('./service', () => service);

// Synthetic only.
const PASSWORD_HASH =
  'scrypt:tETC3giIK8ED_BBYQw9LHQ:OKUfobuasJ7XXa-lb5uKr0M4ruX4ZlpxS_wbnzOZskU3Z2yWXHNWBQDdll1nfx5hUE8LIc7uu4KiAVFqnXixlQ';
const SECRET = 'synthetic-session-secret-for-tests-0001';
const EVENT = '40000000-0000-4000-8000-000000000095';
const NEW_ID = '40000000-0000-4000-8000-000000000094';

const INPUT = {
  title: 'מפגש לבדיקה',
  startsAt: '2027-01-05T18:00',
  place: 'אולם לבדיקה',
  description: 'תיאור לבדיקה',
};

const FIELDS: Record<string, string> = {
  ...INPUT,
  eventId: EVENT,
  cancelled: 'true',
  // A caller must not choose the scope, the year, the status or what the form no longer has.
  municipalityId: 'city-from-attacker',
  academicYearId: 'year-from-attacker',
  status: 'cancelled',
  typeId: 'type-from-attacker',
  schoolId: 'school-from-attacker',
  contact: 'contact-from-attacker',
  representative: 'confirmed',
  endTime: '20:00',
  endsAt: '2027-01-05T20:00',
};

function form(overrides: Record<string, string> = {}): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries({ ...FIELDS, ...overrides })) data.set(name, value);
  return data;
}

type Invoke = (data: FormData) => Promise<unknown>;
const idle = { status: 'idle' } as never;

const ACTIONS: [string, Invoke][] = [
  ['addEventAction', (data) => addEventAction(idle, data)],
  ['updateEventAction', (data) => updateEventAction(idle, data)],
  ['cancelEventAction', (data) => cancelEventAction(data)],
];

function validToken(nowMs: number): string {
  const config = readAdminConfig(process.env);
  if (!config) throw new Error('The test admin configuration was refused');
  return createSessionToken(config, nowMs);
}

beforeEach(() => {
  vi.stubEnv('ADMIN_PASSWORD_HASH', PASSWORD_HASH);
  vi.stubEnv('ADMIN_SESSION_SECRET', SECRET);
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
  state.token = undefined;
  state.redirects = [];
  dbTouches.length = 0;
  revalidatePath.mockReset();
  for (const mock of Object.values(service)) {
    mock.mockReset();
    mock.mockResolvedValue({ ok: true, id: NEW_ID, changed: true });
  }
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

const SESSIONS: [string, () => void][] = [
  ['no cookie', () => {}],
  ['a made-up cookie', () => (state.token = `${Date.now() + SESSION_MS}.${'A'.repeat(43)}`)],
  ['an expired session', () => (state.token = validToken(Date.now() - SESSION_MS - 1))],
  [
    'no admin configuration',
    () => {
      state.token = validToken(Date.now());
      vi.stubEnv('ADMIN_PASSWORD_HASH', '');
    },
  ],
];

it('exposes these three actions and no other: no removed write stays callable', () => {
  const exported = Object.entries(actions)
    .filter(([, value]) => typeof value === 'function')
    .map(([name]) => name);
  expect(exported.sort()).toEqual(ACTIONS.map(([name]) => name).sort());
});

describe.each(ACTIONS)('%s without a session', (_name, invoke) => {
  it.each(SESSIONS)('with %s: goes to the login, reads no input and writes nothing', async (_case, arrange) => {
    arrange();
    const data = form();
    const reads = (['get', 'getAll', 'has', 'entries', 'keys', 'values', 'forEach', Symbol.iterator] as const).map((key) =>
      vi.spyOn(data, key as 'get'),
    );

    await expect(invoke(data)).rejects.toThrow('REDIRECT /admin/login');

    for (const read of reads) expect(read).not.toHaveBeenCalled();
    for (const mock of Object.values(service)) expect(mock).not.toHaveBeenCalled();
    expect(dbTouches).toEqual([]);
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

describe('with a session', () => {
  beforeEach(() => {
    state.token = validToken(Date.now());
  });

  const LIST = '/admin/events';
  /** [action, invoke, service method, arguments after (db, municipalityId), where it goes] */
  const EXPECTED: [string, Invoke, keyof typeof service, unknown[], string][] = [
    ['addEventAction', (d) => addEventAction(idle, d), 'addEvent', [INPUT], LIST],
    ['updateEventAction', (d) => updateEventAction(idle, d), 'updateEvent', [EVENT, INPUT], LIST],
    ['cancelEventAction', (d) => cancelEventAction(d), 'setEventCancelled', [EVENT, true], LIST],
  ];

  it.each(EXPECTED)(
    "%s writes in the server's municipality, refreshes the public pages and redirects",
    async (_name, invoke, method, args, target) => {
      await expect(invoke(form())).rejects.toThrow(/^REDIRECT /);
      expect(state.redirects).toHaveLength(1);
      expect(state.redirects[0]?.split(/[?#]/)[0]).toBe(target);
      expect(service[method]).toHaveBeenCalledTimes(1);
      expect(service[method]).toHaveBeenCalledWith(expect.anything(), 'city-from-server', ...args);
      const refreshed = revalidatePath.mock.calls.map(([path]) => path as string);
      expect(refreshed).toContain('/');
      expect(refreshed).toContain('/events');
    },
  );

  it.each(EXPECTED)('%s: a repeat that changed nothing is still a success', async (_name, invoke, method, _args, target) => {
    service[method].mockResolvedValue({ ok: true, id: NEW_ID, changed: false });
    await expect(invoke(form())).rejects.toThrow(/^REDIRECT /);
    expect(state.redirects[0]?.split(/[?#]/)[0]).toBe(target);
  });

  it.each(EXPECTED)('%s: not_found is no success', async (_name, invoke, method) => {
    service[method].mockResolvedValue({ ok: false, reason: 'not_found' });
    await invoke(form()).catch(() => {});
    expect(state.redirects).toEqual([]);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  const FLAGS: [string, Invoke, keyof typeof service, string, string][] = [
    ['cancelEventAction', (d) => cancelEventAction(d), 'setEventCancelled', 'cancelled', EVENT],
  ];

  it.each(FLAGS)('%s undoes with "false"', async (_name, invoke, method, flag, id) => {
    await expect(invoke(form({ [flag]: 'false' }))).rejects.toThrow(/^REDIRECT /);
    expect(service[method]).toHaveBeenCalledWith(expect.anything(), 'city-from-server', id, false);
  });

  it.each(FLAGS)('%s changes nothing unless the flag is exactly "true" or "false"', async (_name, invoke, method, flag) => {
    for (const value of ['', 'yes', 'TRUE', '1', 'on', ' false']) {
      // Refusing may redirect, answer "not found" or just return; it must not write.
      await invoke(form({ [flag]: value })).catch(() => {});
    }
    expect(service[method]).not.toHaveBeenCalled();
  });

  const REFUSALS: [string, Invoke, keyof typeof service, object, object][] = [
    ['addEventAction', (d) => addEventAction(idle, d), 'addEvent', { startsAt: 'outside_year' }, INPUT],
    ['updateEventAction', (d) => updateEventAction(idle, d), 'updateEvent', { title: 'required' }, INPUT],
  ];

  it.each(REFUSALS)(
    '%s: a refusal stays on the page with the reason and the typed values',
    async (_name, invoke, method, errors, values) => {
      service[method].mockResolvedValue({ ok: false, reason: 'invalid', errors });
      expect(await invoke(form())).toMatchObject({ status: 'invalid', errors, values });
      expect(state.redirects).toEqual([]);
      expect(revalidatePath).not.toHaveBeenCalled();
    },
  );
});
