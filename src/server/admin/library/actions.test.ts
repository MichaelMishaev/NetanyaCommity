import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as actions from './actions';

const { dbTouches, revalidatePath } = vi.hoisted(() => ({ dbTouches: [] as string[], revalidatePath: vi.fn() }));

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath, revalidateTag: vi.fn() }));
vi.mock('next/headers', () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined, set: () => {} }),
}));
vi.mock('next/navigation', () => ({
  redirect: (url: string): never => {
    throw new Error(`REDIRECT ${url}`);
  },
  notFound: (): never => {
    throw new Error('NOT_FOUND');
  },
  unstable_rethrow: (error: unknown) => {
    if (error instanceof Error && /^(REDIRECT|NOT_FOUND)/.test(error.message)) throw error;
  },
}));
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

beforeEach(() => {
  dbTouches.length = 0;
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
});
afterEach(() => {
  vi.restoreAllMocks();
});

// Every export of a 'use server' file is reachable from outside, so every one is checked, whatever its name.
const ALL = Object.entries(actions as Record<string, unknown>).filter(
  (entry): entry is [string, (...args: unknown[]) => Promise<unknown>] => typeof entry[1] === 'function',
);

describe('library actions without a session', () => {
  it('exist', () => {
    expect(ALL.length).toBeGreaterThan(0);
  });

  it.each(ALL)('%s goes to the login, reads no input and writes nothing', async (_name, action) => {
    const data = new FormData();
    data.set('name', 'קטגוריה לבדיקה');
    const reads = (['get', 'getAll', 'has', 'entries', 'keys', 'values', 'forEach', Symbol.iterator] as const).map((key) =>
      vi.spyOn(data, key as 'get'),
    );
    // The form data is the last argument: (data) or (previousState, data).
    const args = [...Array.from({ length: Math.max(action.length - 1, 0) }, () => ({ status: 'idle' })), data];

    await expect(action(...args)).rejects.toThrow('REDIRECT /admin/login');

    for (const read of reads) expect(read).not.toHaveBeenCalled();
    expect(dbTouches).toEqual([]);
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
