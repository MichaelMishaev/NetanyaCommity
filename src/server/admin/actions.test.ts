import { createHash } from 'node:crypto';
import type * as NodeCrypto from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetRateLimit } from '../rate-limit';
import { signInAction, type LoginState } from './actions';

const { kdf, next } = vi.hoisted(() => ({
  kdf: { calls: 0 },
  next: {
    address: '203.0.113.77',
    cookiesSet: [] as unknown[][],
    redirects: [] as string[],
    onRedirect: (): void => {},
  },
}));

vi.mock('next/headers', () => ({
  headers: async () => new Headers({ 'x-forwarded-for': next.address }),
  cookies: async () => ({
    set: (...args: unknown[]) => {
      next.cookiesSet.push(args);
    },
    get: () => undefined,
  }),
}));

vi.mock('next/navigation', () => ({
  redirect: (url: string): never => {
    next.redirects.push(url);
    next.onRedirect();
    throw new Error(`REDIRECT ${url}`);
  },
}));

/** An instant stand-in for scrypt that counts its calls; the "key" is SHA-512 of the password and the salt. */
vi.mock('node:crypto', async (importOriginal) => {
  const actual = await importOriginal<typeof NodeCrypto>();
  const keyOf = (password: string, salt: Buffer): Buffer => actual.createHash('sha512').update(password).update(salt).digest();
  const scrypt = (password: string, salt: Buffer, _length: number, ...rest: unknown[]): void => {
    const done = rest.at(-1) as (error: Error | null, key: Buffer) => void;
    kdf.calls += 1;
    setImmediate(() => done(null, keyOf(password, salt)));
  };
  const scryptSync = (password: string, salt: Buffer): Buffer => {
    kdf.calls += 1;
    return keyOf(password, salt);
  };
  const patched = { ...actual, scrypt, scryptSync };
  return { ...patched, default: patched };
});

const PASSWORD = 'synthetic-passphrase-01';
const WRONG = 'wrong-passphrase-02';
const SALT = Buffer.alloc(16, 0x11);
const KEY = createHash('sha512').update(PASSWORD).update(SALT).digest('base64url');
const HASH = `scrypt:${SALT.toString('base64url')}:${KEY}`;
const SECRET = 'synthetic-session-secret-for-tests-0001';
const IDLE: LoginState = { status: 'idle' };

let written = '';

beforeEach(() => {
  resetRateLimit();
  kdf.calls = 0;
  next.cookiesSet = [];
  next.redirects = [];
  next.onRedirect = () => {};
  written = '';
  vi.stubEnv('ADMIN_PASSWORD_HASH', HASH);
  vi.stubEnv('ADMIN_SESSION_SECRET', SECRET);
  vi.spyOn(process.stderr, 'write').mockImplementation((chunk: unknown) => {
    written += String(chunk);
    return true;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

function form(password: string): FormData {
  const data = new FormData();
  data.set('password', password);
  return data;
}

/** The sign-in lines written to stderr, parsed. */
function signInLines(): Record<string, unknown>[] {
  return written
    .split('\n')
    .filter((line) => line.includes('admin_sign_in'))
    .map((line) => JSON.parse(line) as Record<string, unknown>);
}

const outcomes = (): unknown[] => signInLines().map((line) => line.outcome);

function expectNothingPrivate(...more: string[]): void {
  for (const value of [PASSWORD, WRONG, next.address, HASH, KEY, SALT.toString('base64url'), SECRET, ...more]) {
    expect(written).not.toContain(value);
  }
}

describe('signInAction with something that is not a form', () => {
  it.each([
    ['a string', PASSWORD],
    ['an empty string', ''],
    ['undefined', undefined],
    ['null', null],
    ['an empty object', {}],
    ['an object holding the password', { password: PASSWORD }],
    ['an object whose get is not a function', { get: PASSWORD }],
  ])('answers "wrong" to %s, without verifying a password or signing in', async (_name, input) => {
    await expect(signInAction(IDLE, input as unknown as FormData)).resolves.toEqual({ status: 'wrong' });
    expect(kdf.calls).toBe(0);
    expect(next.cookiesSet).toEqual([]);
    expect(next.redirects).toEqual([]);
    expectNothingPrivate();
  });
});

describe('signInAction leaves a trace of each attempt', () => {
  /** Exactly these fields: nothing about who or what was typed. */
  function expectLine(outcome: string): void {
    const lines = signInLines();
    expect(lines).toHaveLength(1);
    const [line = {}] = lines;
    expect(Object.keys(line).sort()).toEqual(['event', 'level', 'message', 'outcome', 'time']);
    expect(line).toMatchObject({ level: 'info', event: 'admin_sign_in', message: 'admin_sign_in', outcome });
  }

  it('"ok", written before the redirect', async () => {
    let atRedirect: unknown[] = [];
    next.onRedirect = () => {
      atRedirect = outcomes();
    };
    await expect(signInAction(IDLE, form(PASSWORD))).rejects.toThrow('REDIRECT /admin');
    expect(atRedirect).toEqual(['ok']);
    expectLine('ok');

    const [, token] = next.cookiesSet[0] ?? [];
    if (typeof token !== 'string' || token === '') throw new Error('No session token was set');
    const [, signature = token] = token.split('.');
    expectNothingPrivate(token, signature);
  });

  it('"wrong"', async () => {
    await expect(signInAction(IDLE, form(WRONG))).resolves.toEqual({ status: 'wrong' });
    expectLine('wrong');
    expectNothingPrivate();
  });

  it('"rate_limited", after one line for each earlier attempt', async () => {
    for (let i = 0; i < 5; i += 1) await signInAction(IDLE, form(WRONG));
    await expect(signInAction(IDLE, form(PASSWORD))).resolves.toEqual({ status: 'rate_limited' });
    expect(outcomes()).toEqual(['wrong', 'wrong', 'wrong', 'wrong', 'wrong', 'rate_limited']);
    expectNothingPrivate();
  });

  it('"unconfigured"', async () => {
    vi.stubEnv('ADMIN_PASSWORD_HASH', '');
    await expect(signInAction(IDLE, form(PASSWORD))).resolves.toEqual({ status: 'unconfigured' });
    expectLine('unconfigured');
    expectNothingPrivate();
  });
});
