import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSessionToken, SESSION_COOKIE, SESSION_MS } from '../session';
import { moderateSupplierAction } from './actions';

const { auth, getDb, moderateSupplier, resolveMunicipality, revalidatePath } = vi.hoisted(() => ({
  auth: { token: undefined as string | undefined },
  getDb: vi.fn(),
  moderateSupplier: vi.fn(),
  resolveMunicipality: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath }));
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => name === SESSION_COOKIE && auth.token ? { name, value: auth.token } : undefined,
  }),
}));
vi.mock('next/navigation', () => ({
  redirect: (destination: string) => { throw new Error(`REDIRECT ${destination}`); },
  notFound: () => { throw new Error('NOT_FOUND'); },
  unstable_rethrow: () => {},
}));
vi.mock('@/db/client', () => ({ getDb }));
vi.mock('@/server/municipality', () => ({ resolveMunicipality }));
vi.mock('./moderation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./moderation')>()),
  moderateSupplier,
}));

const VENDOR = '4f698054-0d9f-45a1-a6d6-3cf0186afc09';
const NOW = new Date('2026-12-03T10:30:00Z');
const TEST_CONFIG = {
  passwordHash: `scrypt:${Buffer.alloc(16).toString('base64url')}:${Buffer.alloc(64).toString('base64url')}`,
  sessionSecret: 'synthetic '.repeat(4),
};

function form(fields: Record<string, string> = {}): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries({
    id: VENDOR, action: 'hide', version: '3', revision: '3', replacement: '2',
    reason: 'תיקון לדוגמה', ...fields,
  })) {
    data.set(name, value);
  }
  return data;
}

function expectNoModeration() {
  expect(getDb).not.toHaveBeenCalled();
  expect(resolveMunicipality).not.toHaveBeenCalled();
  expect(moderateSupplier).not.toHaveBeenCalled();
  expect(revalidatePath).not.toHaveBeenCalled();
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  vi.stubEnv('ADMIN_PASSWORD_HASH', TEST_CONFIG.passwordHash);
  vi.stubEnv('ADMIN_SESSION_SECRET', TEST_CONFIG.sessionSecret);
  auth.token = undefined;
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe('admin vendor moderation action authorization (F04-M02)', () => {
  it.each(['missing', 'expired'] as const)('rejects a %s session before reading the input or touching storage', async (session) => {
    if (session === 'expired') auth.token = createSessionToken(TEST_CONFIG, Date.now() - SESSION_MS - 1);
    const data = form();
    const readId = vi.spyOn(data, 'get');
    const readFields = vi.spyOn(data, Symbol.iterator);

    await expect(moderateSupplierAction(data)).rejects.toThrow('REDIRECT /admin/login');

    expect(readId).not.toHaveBeenCalled();
    expect(readFields).not.toHaveBeenCalled();
    expectNoModeration();
  });

  it.each([
    { id: 'invalid vendor id', expected: 'NOT_FOUND' },
    { reason: '   ', expected: `REDIRECT /admin/suppliers/${VENDOR}?moderation=invalid` },
    { version: '0', expected: `REDIRECT /admin/suppliers/${VENDOR}?moderation=invalid` },
  ])('rejects malformed fields before touching storage', async ({ expected, ...fields }) => {
    auth.token = createSessionToken(TEST_CONFIG, Date.now());

    await expect(moderateSupplierAction(form(fields))).rejects.toThrow(expected);

    expectNoModeration();
  });
});
