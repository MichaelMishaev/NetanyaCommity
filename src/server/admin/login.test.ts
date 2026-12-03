import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { rateLimit, resetRateLimit } from '../rate-limit';
import type { AdminConfig } from './config';
import { LOGIN_MAX_ATTEMPTS, attemptLogin, type LoginResult } from './login';
import { hashPassword } from './password';
import { SESSION_MS, verifySessionToken } from './session';

const MIN = 60_000;
const T0 = 1_800_000_000_000;
const PASSWORD = 'synthetic-passphrase-01';
const WRONG = 'wrong-passphrase-02';
const CLIENT = '203.0.113.7';

let config: AdminConfig;

beforeAll(async () => {
  config = { passwordHash: await hashPassword(PASSWORD), sessionSecret: 'synthetic-session-secret-for-tests-0001' };
});

beforeEach(() => {
  delete process.env.RATE_LIMIT_MAX_WRITES;
  resetRateLimit();
});

afterEach(() => {
  delete process.env.RATE_LIMIT_MAX_WRITES;
  resetRateLimit();
});

function attempt(password: string, nowMs = T0, clientKey = CLIENT): Promise<LoginResult> {
  return attemptLogin({ password, clientKey, nowMs, config });
}

/** Attempts one after another; returns their kinds. */
async function repeat(times: number, password: string, nowMs = T0, clientKey = CLIENT): Promise<LoginResult['kind'][]> {
  const kinds: LoginResult['kind'][] = [];
  for (let i = 0; i < times; i += 1) kinds.push((await attempt(password, nowMs, clientKey)).kind);
  return kinds;
}

const times = (count: number, kind: LoginResult['kind']): LoginResult['kind'][] => Array.from({ length: count }, () => kind);

describe('attemptLogin', () => {
  it('gives a session token that lasts SESSION_MS for the right password', async () => {
    const result = await attempt(PASSWORD);
    if (result.kind !== 'ok') throw new Error(`expected ok, got ${result.kind}`);
    expect(result.expiresAtMs).toBe(T0 + SESSION_MS);
    expect(verifySessionToken(result.token, config, T0)).toBe(true);
    expect(verifySessionToken(result.token, config, result.expiresAtMs - 1)).toBe(true);
    expect(verifySessionToken(result.token, config, result.expiresAtMs)).toBe(false);
  });

  it('gives a token that dies when the password is changed', async () => {
    const result = await attempt(PASSWORD);
    if (result.kind !== 'ok') throw new Error(`expected ok, got ${result.kind}`);
    const changed = { ...config, passwordHash: await hashPassword('replacement-passphrase-03') };
    expect(verifySessionToken(result.token, changed, T0)).toBe(false);
  });

  it.each([
    ['a wrong password', WRONG],
    ['an empty password', ''],
    ['a short password', 'abc'],
    ['an over-long password', 'p'.repeat(10_000)],
  ])('answers only "wrong" to %s', async (_name, password) => {
    await expect(attempt(password)).resolves.toEqual({ kind: 'wrong' });
  });

  it('answers "wrong" to the stored hash offered as the password', async () => {
    await expect(attempt(config.passwordHash)).resolves.toEqual({ kind: 'wrong' });
  });

  it.each([
    ['any password', PASSWORD],
    ['an empty password', ''],
    ['an over-long password', 'p'.repeat(10_000)],
  ])('is "unconfigured" without configuration, for %s', async (_name, password) => {
    await expect(attemptLogin({ password, clientKey: CLIENT, nowMs: T0, config: null })).resolves.toEqual({ kind: 'unconfigured' });
  });

  it('lets nobody in when the stored hash is malformed', async () => {
    const broken: AdminConfig = { ...config, passwordHash: PASSWORD };
    const result = await attemptLogin({ password: PASSWORD, clientKey: CLIENT, nowMs: T0, config: broken });
    expect(result.kind).not.toBe('ok');
  });
});

describe('the attempt limit', () => {
  it('is 5', () => {
    expect(LOGIN_MAX_ATTEMPTS).toBe(5);
  });

  it('refuses the sixth attempt even with the right password, and gives no token', async () => {
    expect(await repeat(5, WRONG)).toEqual(times(5, 'wrong'));
    await expect(attempt(PASSWORD)).resolves.toEqual({ kind: 'rate_limited' });
  });

  it('counts successful attempts too', async () => {
    expect(await repeat(5, PASSWORD)).toEqual(times(5, 'ok'));
    expect(await repeat(1, PASSWORD)).toEqual(['rate_limited']);
  });

  it('still allows the right password on the fifth attempt', async () => {
    await repeat(4, WRONG);
    expect(await repeat(1, PASSWORD)).toEqual(['ok']);
    expect(await repeat(1, WRONG)).toEqual(['rate_limited']);
  });

  it('is not reset by a successful sign-in', async () => {
    await repeat(3, WRONG);
    await repeat(1, PASSWORD);
    await repeat(1, WRONG);
    expect(await repeat(1, WRONG)).toEqual(['rate_limited']);
  });

  it.each([
    ['empty', ''],
    ['over-long', 'p'.repeat(10_000)],
  ])('counts %s passwords', async (_name, password) => {
    await repeat(5, password);
    expect(await repeat(1, PASSWORD)).toEqual(['rate_limited']);
  });

  it('opens again after the 10-minute window; refused attempts do not extend it', async () => {
    await repeat(5, WRONG);
    expect(await repeat(10, WRONG, T0 + 5 * MIN)).toEqual(times(10, 'rate_limited'));
    expect(await repeat(1, PASSWORD, T0 + 9 * MIN)).toEqual(['rate_limited']);
    expect(await repeat(1, PASSWORD, T0 + 10 * MIN + 1)).toEqual(['ok']);
  });

  it('counts each client on its own', async () => {
    await repeat(6, WRONG);
    expect(await repeat(1, PASSWORD, T0, '198.51.100.9')).toEqual(['ok']);
  });

  it('holds when many attempts arrive at once', async () => {
    const results = await Promise.all(Array.from({ length: 20 }, () => attempt(WRONG)));
    expect(results.filter((r) => r.kind === 'wrong')).toHaveLength(5);
    expect(results.filter((r) => r.kind === 'rate_limited')).toHaveLength(15);
  });

  it('gives at most 5 tokens when many right passwords arrive at once', async () => {
    const results = await Promise.all(Array.from({ length: 20 }, () => attempt(PASSWORD)));
    expect(results.filter((r) => r.kind === 'ok')).toHaveLength(5);
    expect(results.filter((r) => r.kind === 'rate_limited')).toHaveLength(15);
  });

  // The browser tests and a deployment may raise or lower the vendor-save limit.
  it.each(['1000', '1'])('stays 5 when RATE_LIMIT_MAX_WRITES is %s', async (value) => {
    process.env.RATE_LIMIT_MAX_WRITES = value;
    expect(await repeat(6, WRONG)).toEqual([...times(5, 'wrong'), 'rate_limited']);
  });

  it('does not use up the vendor-save writes of the same client', async () => {
    await repeat(8, WRONG);
    for (let i = 0; i < 10; i += 1) expect(rateLimit(CLIENT, T0)).toBe(true);
    expect(rateLimit(CLIENT, T0)).toBe(false);
  });
});
