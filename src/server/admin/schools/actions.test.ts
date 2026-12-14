import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readAdminConfig } from '../config';
import { createSessionToken, SESSION_MS } from '../session';
import {
  addChairAction,
  addSchoolAction,
  addSchoolChairsAction,
  addSchoolsAction,
  archiveSchoolAction,
  endChairAction,
  renameSchoolAction,
  replaceChairAction,
  updateChairAction,
} from './actions';

const { state, service, revalidatePath, dbTouches } = vi.hoisted(() => ({
  state: { token: undefined as string | undefined, redirects: [] as string[] },
  service: {
    listAdminSchools: vi.fn(),
    getAdminSchool: vi.fn(),
    addSchool: vi.fn(),
    addSchoolChairs: vi.fn(),
    addSchools: vi.fn(),
    renameSchool: vi.fn(),
    setSchoolArchived: vi.fn(),
    addChair: vi.fn(),
    updateChair: vi.fn(),
    replaceChair: vi.fn(),
    endChair: vi.fn(),
  },
  revalidatePath: vi.fn(),
  dbTouches: [] as string[],
}));

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath, revalidateTag: vi.fn() }));
vi.mock('next/headers', () => ({
  headers: async () => new Headers({ 'x-forwarded-for': '203.0.113.78' }),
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
const SCHOOL = '40000000-0000-4000-8000-000000000098';
const CHAIR = '40000000-0000-4000-8000-000000000099';
const NEW_ID = '40000000-0000-4000-8000-000000000097';
/** Half an hour after midnight in Israel, while UTC is still on the day before. */
const NOW = new Date('2026-12-31T22:30:00Z');
const TODAY_IN_ISRAEL = '2027-01-01';

const FIELDS: Record<string, string> = {
  schoolId: SCHOOL,
  chairId: CHAIR,
  name: 'בית ספר בדיקה',
  fullName: 'דנה בדיקה',
  positionTitle: 'תפקיד לדוגמה',
  date: '2026-12-01',
  archived: 'true',
  // A caller must not choose the scope or the day.
  municipalityId: 'city-from-attacker',
  today: '2099-01-01',
};

function form(overrides: Record<string, string> = {}): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries({ ...FIELDS, ...overrides })) data.set(name, value);
  return data;
}

type Invoke = (data: FormData) => Promise<unknown>;
const idle = { status: 'idle' } as never;

const ACTIONS: [string, Invoke][] = [
  ['addSchoolAction', (data) => addSchoolAction(idle, data)],
  ['addSchoolChairsAction', (data) => addSchoolChairsAction(idle, data)],
  ['addSchoolsAction', (data) => addSchoolsAction(idle, data)],
  ['renameSchoolAction', (data) => renameSchoolAction(idle, data)],
  ['archiveSchoolAction', (data) => archiveSchoolAction(data)],
  ['addChairAction', (data) => addChairAction(idle, data)],
  ['updateChairAction', (data) => updateChairAction(idle, data)],
  ['replaceChairAction', (data) => replaceChairAction(idle, data)],
  ['endChairAction', (data) => endChairAction(idle, data)],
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
    mock.mockResolvedValue({ ok: true, id: NEW_ID, changed: true });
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

  const chair = { fullName: FIELDS.fullName, positionTitle: FIELDS.positionTitle };
  const SCHOOL_PAGE = `/admin/schools/${SCHOOL}`;

  it('adds a pasted list in the server municipality and returns to the admin dashboard', async () => {
    const data = new FormData();
    data.set('schoolNames', 'אלון\r\n\r\nברוש');
    await expect(addSchoolsAction(idle, data)).rejects.toThrow('REDIRECT /admin');
    expect(service.addSchools).toHaveBeenCalledWith(expect.anything(), 'city-from-server', ['אלון', '', 'ברוש']);
    expect(revalidatePath).toHaveBeenCalledWith('/');
  });

  it('keeps each new school paired with its representative and role', async () => {
    const data = form({ academicYearId: 'year-from-form' });
    data.append('name', 'בית ספר נוסף');
    data.append('fullName', '');
    data.append('positionTitle', '');
    await expect(addSchoolsAction(idle, data)).rejects.toThrow('REDIRECT /admin');
    expect(service.addSchools).toHaveBeenCalledWith(expect.anything(), 'city-from-server', [
      { name: FIELDS.name, ...chair },
      { name: 'בית ספר נוסף', fullName: '', positionTitle: '' },
    ], 'year-from-form');
  });

  it('rejects a batch with misaligned columns without calling the service', async () => {
    const data = form();
    data.append('fullName', 'שם ללא שורת בית ספר');
    await expect(addSchoolChairsAction(idle, data)).resolves.toMatchObject({ result: { reason: 'malformed' } });
    expect(service.addSchoolChairs).not.toHaveBeenCalled();
  });
  /** [action, invoke, service method, arguments after (db, municipalityId), where it goes] */
  const EXPECTED: [string, Invoke, keyof typeof service, unknown[], string][] = [
    ['addSchoolAction', (d) => addSchoolAction(idle, d), 'addSchool', [FIELDS.name], '/admin'],
    ['renameSchoolAction', (d) => renameSchoolAction(idle, d), 'renameSchool', [SCHOOL, FIELDS.name], SCHOOL_PAGE],
    ['archiveSchoolAction', (d) => archiveSchoolAction(d), 'setSchoolArchived', [SCHOOL, true], '/admin/schools'],
    ['addChairAction', (d) => addChairAction(idle, d), 'addChair', [SCHOOL, chair], '/admin'],
    ['updateChairAction', (d) => updateChairAction(idle, d), 'updateChair', [SCHOOL, CHAIR, chair], SCHOOL_PAGE],
    // `today` is the date in Israel, from the server's clock.
    [
      'replaceChairAction',
      (d) => replaceChairAction(idle, d),
      'replaceChair',
      [SCHOOL, CHAIR, chair, '2026-12-01', TODAY_IN_ISRAEL],
      SCHOOL_PAGE,
    ],
    ['endChairAction', (d) => endChairAction(idle, d), 'endChair', [SCHOOL, CHAIR, '2026-12-01', TODAY_IN_ISRAEL], SCHOOL_PAGE],
  ];

  it.each(EXPECTED)(
    "%s writes in the server's municipality, refreshes the home and redirects",
    async (_name, invoke, method, args, target) => {
      await expect(invoke(form())).rejects.toThrow(/^REDIRECT /);
      expect(state.redirects).toHaveLength(1);
      expect(state.redirects[0]?.split(/[?#]/)[0]).toBe(target);
      expect(service[method]).toHaveBeenCalledTimes(1);
      expect(service[method]).toHaveBeenCalledWith(expect.anything(), 'city-from-server', ...args);
      expect(revalidatePath.mock.calls.map(([path]) => path as string)).toContain('/');
    },
  );

  it.each(EXPECTED)('%s: a repeat that changed nothing is still a success', async (_name, invoke, method, _args, target) => {
    service[method].mockResolvedValue({ ok: true, id: NEW_ID, changed: false });
    await expect(invoke(form())).rejects.toThrow(/^REDIRECT /);
    expect(state.redirects[0]?.split(/[?#]/)[0]).toBe(target);
  });

  it('archiveSchoolAction restores with "false"', async () => {
    await expect(archiveSchoolAction(form({ archived: 'false' }))).rejects.toThrow(/^REDIRECT \/admin\/schools($|[?#])/);
    expect(service.setSchoolArchived).toHaveBeenCalledWith(expect.anything(), 'city-from-server', SCHOOL, false);
  });

  it.each(['', 'yes', 'TRUE', '1', 'on'])('archiveSchoolAction changes nothing for archived=%j', async (archived) => {
    // Refusing may redirect, answer "not found" or just return; it must not write.
    await archiveSchoolAction(form({ archived })).catch(() => {});
    expect(service.setSchoolArchived).not.toHaveBeenCalled();
  });

  const REFUSALS: [string, Invoke, keyof typeof service, object, string[]][] = [
    [
      'addSchoolAction',
      (d) => addSchoolAction(idle, d),
      'addSchool',
      { ok: false, reason: 'invalid', errors: { name: 'duplicate' } },
      ['duplicate', FIELDS.name as string],
    ],
    [
      'renameSchoolAction',
      (d) => renameSchoolAction(idle, d),
      'renameSchool',
      { ok: false, reason: 'invalid', errors: { name: 'too_long' } },
      ['too_long', FIELDS.name as string],
    ],
    [
      'addChairAction (occupied)',
      (d) => addChairAction(idle, d),
      'addChair',
      { ok: false, reason: 'occupied' },
      ['occupied', FIELDS.fullName as string, FIELDS.positionTitle as string],
    ],
    [
      'updateChairAction',
      (d) => updateChairAction(idle, d),
      'updateChair',
      { ok: false, reason: 'invalid', errors: { fullName: 'required' } },
      ['required', FIELDS.positionTitle as string],
    ],
    [
      'replaceChairAction',
      (d) => replaceChairAction(idle, d),
      'replaceChair',
      { ok: false, reason: 'invalid', errors: { date: 'future_date' } },
      ['future_date', FIELDS.fullName as string, FIELDS.date as string],
    ],
    [
      'endChairAction',
      (d) => endChairAction(idle, d),
      'endChair',
      { ok: false, reason: 'invalid', errors: { date: 'before_start' } },
      ['before_start', FIELDS.date as string],
    ],
  ];

  it.each(REFUSALS)(
    '%s: a refusal stays on the page with the reason and the typed values',
    async (_name, invoke, method, result, kept) => {
      service[method].mockResolvedValue(result);
      const answer = JSON.stringify(await invoke(form()));
      for (const text of kept) expect(answer).toContain(text);
      expect(state.redirects).toEqual([]);
      expect(revalidatePath).not.toHaveBeenCalled();
    },
  );
});
