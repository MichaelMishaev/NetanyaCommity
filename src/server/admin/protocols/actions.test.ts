import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readAdminConfig } from '../config';
import { createSessionToken, SESSION_MS } from '../session';
import * as actions from './actions';

const { state, revalidatePath, touches } = vi.hoisted(() => ({
  state: { token: undefined as string | undefined },
  revalidatePath: vi.fn(),
  touches: [] as string[],
}));

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath, revalidateTag: vi.fn() }));
vi.mock('next/headers', () => ({
  headers: async () => new Headers({ 'x-forwarded-for': '203.0.113.81' }),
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
    redirect: (url: string): never => control(`REDIRECT ${url}`),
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
          touches.push(key);
          throw new Error(`The database was used: ${key}`);
        },
      },
    ),
}));
vi.mock('../../municipality', () => ({
  resolveMunicipality: async () => {
    touches.push('municipality');
    return { id: 'city-from-server', slug: 'test', name: 'עיר בדיקה' };
  },
}));

// Synthetic only.
const PASSWORD_HASH =
  'scrypt:tETC3giIK8ED_BBYQw9LHQ:OKUfobuasJ7XXa-lb5uKr0M4ruX4ZlpxS_wbnzOZskU3Z2yWXHNWBQDdll1nfx5hUE8LIc7uu4KiAVFqnXixlQ';
const SECRET = 'synthetic-session-secret-for-tests-0001';
const ID = '40000000-0000-4000-8000-000000000095';

function form(): FormData {
  const data = new FormData();
  const fields = {
    eventId: ID,
    protocolId: ID,
    body: 'תוכן לבדיקה',
    visible: 'true',
    archived: 'true',
    version: '1',
  };
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}

// Every export of a 'use server' module can be called by anyone, whatever its name.
const ACTIONS = Object.entries(actions as Record<string, unknown>).filter(
  (entry): entry is [string, (...args: unknown[]) => Promise<unknown>] => typeof entry[1] === 'function',
);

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
  touches.length = 0;
  revalidatePath.mockReset();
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

// The type setting's action is gone (D-039); a new action here must be added knowingly.
it('exports the archive action and nothing else', () => {
  expect(ACTIONS.map(([name]) => name)).toEqual(['setProtocolArchivedAction']);
});

describe.each(ACTIONS)('%s without a session', (_name, action) => {
  it.each(SESSIONS)('with %s: goes to the login, reads no input and writes nothing', async (_case, arrange) => {
    arrange();
    const data = form();
    const reads = (['get', 'getAll', 'has', 'entries', 'keys', 'values', 'forEach', Symbol.iterator] as const).map((key) =>
      vi.spyOn(data, key as 'get'),
    );

    // The same form in both places serves `(formData)` and `(previousState, formData)`.
    await expect(action(data, data)).rejects.toThrow('REDIRECT /admin/login');

    for (const read of reads) expect(read).not.toHaveBeenCalled();
    expect(touches).toEqual([]);
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
