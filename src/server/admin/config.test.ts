import { afterEach, describe, expect, it, vi } from 'vitest';
import { readAdminConfig } from './config';
import { hashPassword } from './password';

/** Synthetic values in the stored format; no real password is behind them. */
const SALT = Buffer.alloc(16, 0x11).toString('base64url');
const KEY = Buffer.alloc(64, 0x22).toString('base64url');
const HASH = `scrypt:${SALT}:${KEY}`;
const SECRET = 's'.repeat(32);

const env = (hash: string | undefined, secret: string | undefined): Record<string, string | undefined> => ({
  ADMIN_PASSWORD_HASH: hash,
  ADMIN_SESSION_SECRET: secret,
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('readAdminConfig', () => {
  it('returns the hash and the secret as given', () => {
    expect(readAdminConfig(env(HASH, SECRET))).toEqual({ passwordHash: HASH, sessionSecret: SECRET });
  });

  it('accepts a hash made by hashPassword', async () => {
    const hash = await hashPassword('synthetic-passphrase-01');
    expect(readAdminConfig(env(hash, SECRET))).toEqual({ passwordHash: hash, sessionSecret: SECRET });
  });

  it('accepts a secret longer than 32 characters', () => {
    const secret = 'k'.repeat(100);
    expect(readAdminConfig(env(HASH, secret))).toEqual({ passwordHash: HASH, sessionSecret: secret });
  });

  it('is null with nothing configured', () => {
    expect(readAdminConfig({})).toBeNull();
    expect(readAdminConfig(env(undefined, undefined))).toBeNull();
    expect(readAdminConfig(env('', ''))).toBeNull();
  });

  it('is null when the hash is missing or empty', () => {
    expect(readAdminConfig(env(undefined, SECRET))).toBeNull();
    expect(readAdminConfig(env('', SECRET))).toBeNull();
  });

  it('is null when the secret is missing or empty', () => {
    expect(readAdminConfig(env(HASH, undefined))).toBeNull();
    expect(readAdminConfig(env(HASH, ''))).toBeNull();
  });

  it('is null when the secret is shorter than 32 characters', () => {
    expect(readAdminConfig(env(HASH, 's'.repeat(31)))).toBeNull();
    expect(readAdminConfig(env(HASH, 's'))).toBeNull();
  });

  it.each([
    ['a plain password instead of a hash', 'synthetic-passphrase-01'],
    ['a $-separated scrypt string', `scrypt$${SALT}$${KEY}`],
    ['a bcrypt-style string', `$2b$12$${'a'.repeat(53)}`],
    ['what is left after $ expansion', 'scrypt'],
    ['another algorithm name', `sha256:${SALT}:${KEY}`],
    ['no salt', `scrypt::${KEY}`],
    ['no key', `scrypt:${SALT}:`],
    ['a truncated key', `scrypt:${SALT}:${KEY.slice(0, 20)}`],
    ['an extra part', `${HASH}:extra`],
  ])('is null when the hash is %s', (_name, hash) => {
    expect(readAdminConfig(env(hash, SECRET))).toBeNull();
  });

  it('is null when the two values are swapped', () => {
    expect(readAdminConfig(env(SECRET, HASH))).toBeNull();
  });

  it('reads only the object it is given, not process.env', () => {
    vi.stubEnv('ADMIN_PASSWORD_HASH', HASH);
    vi.stubEnv('ADMIN_SESSION_SECRET', SECRET);
    expect(readAdminConfig({})).toBeNull();
  });
});
