import { createHash } from 'node:crypto';
import type * as NodeCrypto from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Login from './login';

/**
 * A stand-in for scrypt that finishes only when the test says so, so what runs at once can be counted.
 * Its "key" is SHA-512 of the password and the salt: instant, and still right only for the right password.
 */
const { kdf } = vi.hoisted(() => ({
  kdf: { started: 0, running: 0, peak: 0, pending: [] as ((error: Error | null) => void)[] },
}));

vi.mock('node:crypto', async (importOriginal) => {
  const actual = await importOriginal<typeof NodeCrypto>();
  const keyOf = (password: string, salt: Buffer): Buffer => actual.createHash('sha512').update(password).update(salt).digest();
  const scrypt = (password: string, salt: Buffer, _length: number, ...rest: unknown[]): void => {
    const done = rest.at(-1) as (error: Error | null, key: Buffer) => void;
    kdf.started += 1;
    kdf.running += 1;
    kdf.peak = Math.max(kdf.peak, kdf.running);
    kdf.pending.push((error) => {
      kdf.running -= 1;
      done(error, keyOf(password, salt));
    });
  };
  const scryptSync = (password: string, salt: Buffer): Buffer => {
    kdf.started += 1;
    return keyOf(password, salt);
  };
  const patched = { ...actual, scrypt, scryptSync };
  return { ...patched, default: patched };
});

const PASSWORD = 'synthetic-passphrase-01';
const WRONG = 'wrong-passphrase-02';
const SALT = Buffer.alloc(16, 0x11);
const CONFIG = {
  passwordHash: `scrypt:${SALT.toString('base64url')}:${createHash('sha512').update(PASSWORD).update(SALT).digest('base64url')}`,
  sessionSecret: 'synthetic-session-secret-for-tests-0001',
};
const T0 = 1_800_000_000_000;
/** 2 running and 8 waiting. */
const ROOM = 10;

let login: typeof Login;
let nextAddress = 0;

beforeEach(async () => {
  // Fresh modules, so a failing test cannot leave its slots taken for the next one.
  vi.resetModules();
  login = await import('./login');
  Object.assign(kdf, { started: 0, running: 0, peak: 0, pending: [] });
  nextAddress = 0;
});

type Attempt = { result: Login.LoginResult | 'threw' | 'pending' };

/** Sends an attempt, from an address of its own unless one is given. */
function send(password = WRONG, clientKey = `198.51.100.${(nextAddress += 1)}`): Attempt {
  const attempt: Attempt = { result: 'pending' };
  void login.attemptLogin({ password, clientKey, nowMs: T0, config: CONFIG }).then(
    (result) => {
      attempt.result = result;
    },
    () => {
      attempt.result = 'threw';
    },
  );
  return attempt;
}

const flood = (count: number, password = WRONG): Attempt[] => Array.from({ length: count }, () => send(password));

const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

async function finishOne(error: Error | null = null): Promise<void> {
  kdf.pending.shift()?.(error);
  await settle();
}

/** Finishes derivations one by one until none is left; every attempt must then have its answer. */
async function finishAll(attempts: Attempt[], error: Error | null = null): Promise<void> {
  await settle();
  for (let i = 0; i < 200 && kdf.pending.length > 0; i += 1) await finishOne(error);
  expect(attempts.filter((attempt) => attempt.result === 'pending')).toHaveLength(0);
}

const kinds = (attempts: Attempt[]): string[] =>
  attempts.map((attempt) => (typeof attempt.result === 'string' ? attempt.result : attempt.result.kind));

const all = (count: number, kind: string): string[] => Array.from({ length: count }, () => kind);

describe('password verifications are bounded', () => {
  it('allows 2 to run and 8 to wait', () => {
    expect(login.MAX_VERIFICATIONS_RUNNING).toBe(2);
    expect(login.MAX_VERIFICATIONS_WAITING).toBe(8);
  });

  it('runs 2 at once, holds 8 and refuses the rest of a flood at once, without deriving for them', async () => {
    const attempts = flood(30);
    await settle();

    expect(kdf.running).toBe(2);
    expect(kdf.started).toBe(2);
    expect(kinds(attempts.slice(0, ROOM))).toEqual(all(ROOM, 'pending'));
    expect(attempts.slice(ROOM).map((attempt) => attempt.result)).toEqual(Array.from({ length: 20 }, () => ({ kind: 'rate_limited' })));

    await finishAll(attempts);
    expect(kinds(attempts.slice(0, ROOM))).toEqual(all(ROOM, 'wrong'));
    expect(kdf.started).toBe(ROOM);
    expect(kdf.peak).toBe(2);
  });

  it('refuses the right password too while there is no room', async () => {
    const waiting = flood(ROOM);
    const late = send(PASSWORD);
    await settle();
    expect(late.result).toEqual({ kind: 'rate_limited' });
    await finishAll(waiting);
    expect(kdf.started).toBe(ROOM);
  });

  it('gives each waiting attempt its turn, and a right password among them its session', async () => {
    const before = flood(ROOM - 1);
    const right = send(PASSWORD);
    await settle();
    await finishOne();
    expect(kdf.running).toBe(2);
    expect(kdf.started).toBe(3);

    await finishAll([...before, right]);
    expect(kinds(before)).toEqual(all(ROOM - 1, 'wrong'));
    expect(kinds([right])).toEqual(['ok']);
    expect(kdf.peak).toBe(2);
  });

  it('takes one more as soon as one is done, and only one', async () => {
    const first = flood(ROOM);
    await settle();
    await finishOne();

    const next = send();
    const tooMany = send();
    await settle();
    expect(next.result).toBe('pending');
    expect(tooMany.result).toEqual({ kind: 'rate_limited' });

    await finishAll([...first, next]);
    expect(kinds([next])).toEqual(['wrong']);
    expect(kdf.peak).toBe(2);
  });

  it("does not count an attempt refused for lack of room against that address's 5", async () => {
    const address = '203.0.113.7';
    const earlier = Array.from({ length: 3 }, () => send(WRONG, address));
    await finishAll(earlier);

    const others = flood(ROOM);
    const refused = Array.from({ length: 7 }, () => send(WRONG, address));
    await settle();
    expect(refused.map((attempt) => attempt.result)).toEqual(Array.from({ length: 7 }, () => ({ kind: 'rate_limited' })));
    await finishAll([...others, ...refused]);
    expect(kdf.started).toBe(earlier.length + ROOM);

    // Three of the address's five were checked, so two are left, and no more.
    const left = [send(WRONG, address), send(PASSWORD, address)];
    await finishAll(left);
    expect(kinds(left)).toEqual(['wrong', 'ok']);
    const sixth = send(PASSWORD, address);
    await finishAll([sixth]);
    expect(kinds([sixth])).toEqual(['rate_limited']);
    expect(kdf.started).toBe(earlier.length + ROOM + left.length);
  });

  it('does not give room to attempts the per-address limit already refuses', async () => {
    const oneAddress = Array.from({ length: 30 }, () => send(WRONG, '203.0.113.7'));
    await settle();
    const others = flood(ROOM - login.LOGIN_MAX_ATTEMPTS);
    await settle();
    expect(kinds(others)).toEqual(all(others.length, 'pending'));
    await finishAll([...oneAddress, ...others]);
    expect(kinds(others)).toEqual(all(others.length, 'wrong'));
  });
});

describe('slots are given back', () => {
  it.each([
    ['success', PASSWORD, null, 'ok'],
    ['failure', WRONG, null, 'wrong'],
  ] as const)('after %s', async (_name, password, error, kind) => {
    for (let round = 0; round < 3; round += 1) {
      const attempts = flood(ROOM, password);
      await finishAll(attempts, error);
      expect(kinds(attempts)).toEqual(all(ROOM, kind));
    }
    expect(kdf.started).toBe(3 * ROOM);
    expect(kdf.peak).toBe(2);
  });

  it('after verifications that threw', async () => {
    for (let round = 0; round < 3; round += 1) {
      const failing = flood(ROOM);
      await finishAll(failing, new Error('synthetic derivation failure'));
      expect(kinds(failing)).not.toContain('ok');
    }
    // Every one of them reached its derivation: none was refused for a slot that stayed taken.
    expect(kdf.started).toBe(3 * ROOM);

    const after = send(PASSWORD);
    await finishAll([after]);
    expect(kinds([after])).toEqual(['ok']);
    expect(kdf.peak).toBe(2);
  });

  it('so that a waiting attempt still runs when the one before it threw', async () => {
    const attempts = flood(3);
    await settle();
    await finishOne(new Error('synthetic derivation failure'));
    expect(kdf.started).toBe(3);
    await finishAll(attempts);
    expect(kinds(attempts.slice(1))).toEqual(['wrong', 'wrong']);
  });
});
