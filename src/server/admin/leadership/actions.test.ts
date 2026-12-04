import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readAdminConfig } from '../config';
import { createSessionToken, SESSION_COOKIE, SESSION_MS } from '../session';
import { addMemberAction, endMemberAction, moveMemberAction, restoreMemberAction, updateMemberAction } from './actions';

const { state, service, revalidatePath, dbTouches } = vi.hoisted(() => ({
  state: { token: undefined as string | undefined, redirects: [] as string[] },
  service: {
    getAdminLeadership: vi.fn(),
    addMember: vi.fn(),
    updateMember: vi.fn(),
    moveMember: vi.fn(),
    endMember: vi.fn(),
    restoreMember: vi.fn(),
  },
  revalidatePath: vi.fn(),
  dbTouches: [] as string[],
}));

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath, revalidateTag: vi.fn() }));
vi.mock('next/headers', () => ({
  headers: async () => new Headers({ 'x-forwarded-for': '203.0.113.77' }),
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

const PASSWORD_HASH =
  'scrypt:tETC3giIK8ED_BBYQw9LHQ:OKUfobuasJ7XXa-lb5uKr0M4ruX4ZlpxS_wbnzOZskU3Z2yWXHNWBQDdll1nfx5hUE8LIc7uu4KiAVFqnXixlQ';
const SECRET = 'synthetic-session-secret-for-tests-0001';
const MEMBERSHIP = '30000000-0000-4000-8000-000000000099';
/** Half an hour after midnight in Israel, while UTC is still on the day before. */
const NOW = new Date('2026-12-31T22:30:00Z');

const FIELDS: Record<string, string> = {
  membershipId: MEMBERSHIP,
  fullName: 'דנה בדיקה',
  positionTitle: 'תפקיד לדוגמה',
  direction: 'up',
  endDate: '2026-12-01',
  // A caller must not choose the scope.
  municipalityId: 'city-from-attacker',
};

function form(overrides: Record<string, string> = {}): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries({ ...FIELDS, ...overrides })) data.set(name, value);
  return data;
}

type Invoke = (data: FormData) => Promise<unknown>;
const idle = { status: 'idle' } as never;

const ACTIONS: [string, Invoke][] = [
  ['addMemberAction', (data) => addMemberAction(idle, data)],
  ['updateMemberAction', (data) => updateMemberAction(idle, data)],
  ['moveMemberAction', (data) => moveMemberAction(data)],
  ['endMemberAction', (data) => endMemberAction(idle, data)],
  ['restoreMemberAction', (data) => restoreMemberAction(data)],
];

function validToken(nowMs: number): string {
  const config = readAdminConfig(process.env);
  if (!config) throw new Error('The test admin configuration was refused');
  return createSessionToken(config, nowMs);
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  vi.stubEnv('ADMIN_PASSWORD_HASH', PASSWORD_HASH);
  vi.stubEnv('ADMIN_SESSION_SECRET', SECRET);
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
  state.token = undefined;
  state.redirects = [];
  dbTouches.length = 0;
  revalidatePath.mockReset();
  for (const mock of Object.values(service)) {
    mock.mockReset();
    mock.mockResolvedValue({ ok: true, id: MEMBERSHIP, changed: true });
  }
});

afterEach(() => {
  vi.useRealTimers();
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

describe.each(ACTIONS)('%s without a session', (_name, invoke) => {
  it.each(SESSIONS)('with %s: goes to the login, reads no input and writes nothing', async (_case, arrange) => {
    arrange();
    const data = form({ steps: '3' });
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
    expect(SESSION_COOKIE).toBe('admin_session');
  });

  const member = { fullName: FIELDS.fullName, positionTitle: FIELDS.positionTitle };
  const EXPECTED: [string, Invoke, keyof typeof service, unknown[]][] = [
    ['addMemberAction', (d) => addMemberAction(idle, d), 'addMember', [member]],
    ['updateMemberAction', (d) => updateMemberAction(idle, d), 'updateMember', [MEMBERSHIP, member]],
    // The form carries no `steps`: one place.
    ['moveMemberAction', (d) => moveMemberAction(d), 'moveMember', [MEMBERSHIP, 'up', 1]],
    // `today` is the date in Israel, from the server's clock.
    ['endMemberAction', (d) => endMemberAction(idle, d), 'endMember', [MEMBERSHIP, '2026-12-01', '2027-01-01']],
    ['restoreMemberAction', (d) => restoreMemberAction(d), 'restoreMember', [MEMBERSHIP]],
  ];

  it.each(EXPECTED)(
    "%s writes in the server's municipality, refreshes the home and returns to the list",
    async (_name, invoke, method, args) => {
      await expect(invoke(form())).rejects.toThrow(/^REDIRECT \/admin\/leadership($|[?#])/);
      expect(service[method]).toHaveBeenCalledTimes(1);
      expect(service[method]).toHaveBeenCalledWith(expect.anything(), 'city-from-server', ...args);
      expect(revalidatePath.mock.calls.map(([path]) => path as string)).toContain('/');
    },
  );

  it.each(['', 'sideways', 'UP'])('moveMemberAction moves nothing for the direction %j', async (direction) => {
    // Refusing may redirect, answer "not found" or just return; it must not move.
    await moveMemberAction(form({ direction })).catch(() => {});
    expect(service.moveMember).not.toHaveBeenCalled();
  });

  it.each([
    ['up', '1', 1],
    ['up', '2', 2],
    ['down', '7', 7],
    ['down', '100', 100],
  ])('moveMemberAction moves %s by steps %j in one call', async (direction, steps, expected) => {
    await expect(moveMemberAction(form({ direction, steps }))).rejects.toThrow(/^REDIRECT \/admin\/leadership($|[?#])/);
    expect(service.moveMember).toHaveBeenCalledTimes(1);
    expect(service.moveMember).toHaveBeenCalledWith(
      expect.anything(),
      'city-from-server',
      MEMBERSHIP,
      direction,
      expected,
    );
  });

  // Present but not a whole number 1..100. An empty value is present, so it is not "missing".
  it.each(['', ' ', '0', '-1', '-0', '101', '1000', '1.5', '0.5', '2abc', 'abc', 'two', 'NaN', 'Infinity', '1,2'])(
    'moveMemberAction moves nothing for steps %j',
    async (steps) => {
      await moveMemberAction(form({ steps })).catch(() => {});
      expect(service.moveMember).not.toHaveBeenCalled();
    },
  );

  it('moveMemberAction moves nothing when steps is a file', async () => {
    const data = form();
    data.set('steps', new File(['2'], 'steps.txt'));
    await moveMemberAction(data).catch(() => {});
    expect(service.moveMember).not.toHaveBeenCalled();
  });
});
