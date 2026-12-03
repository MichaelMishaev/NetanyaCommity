import type * as NodeCrypto from 'node:crypto';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH, hashPassword, isPasswordHash, verifyPassword } from './password';

/** Counts key derivations, to show that an over-long password is never hashed. Behaviour is unchanged. */
const { kdf } = vi.hoisted(() => ({ kdf: { calls: 0 } }));

vi.mock('node:crypto', async (importOriginal) => {
  const actual = await importOriginal<typeof NodeCrypto>();
  const counted = <F extends (...args: never[]) => unknown>(fn: F): F =>
    new Proxy(fn, {
      apply(target, thisArg, args: unknown[]) {
        kdf.calls += 1;
        return Reflect.apply(target, thisArg, args) as unknown;
      },
    });
  const patched = { ...actual, scrypt: counted(actual.scrypt), scryptSync: counted(actual.scryptSync) };
  return { ...patched, default: patched };
});

const PASSWORD = 'synthetic-passphrase-01';
const STORED_FORMAT = /^scrypt:[A-Za-z0-9_-]+:[A-Za-z0-9_-]{86}$/;
const SALT = Buffer.alloc(16, 0x11).toString('base64url');
const KEY = Buffer.alloc(64, 0x22).toString('base64url');

let stored = '';
let salt = '';
let key = '';

beforeAll(async () => {
  stored = await hashPassword(PASSWORD);
  [, salt = '', key = ''] = stored.split(':');
});

/** The same text with another first character. */
const altered = (value: string): string => `${value.startsWith('A') ? 'B' : 'A'}${value.slice(1)}`;

describe('length limits', () => {
  it('are 6 and 200', () => {
    expect(MIN_PASSWORD_LENGTH).toBe(6);
    expect(MAX_PASSWORD_LENGTH).toBe(200);
  });
});

describe('hashPassword', () => {
  it('returns scrypt:<salt>:<key> with a 16-byte salt and a 64-byte key', () => {
    expect(stored).toMatch(STORED_FORMAT);
    expect(Buffer.from(salt, 'base64url')).toHaveLength(16);
    expect(Buffer.from(key, 'base64url')).toHaveLength(64);
  });

  it('contains no $, which Next would expand in an env file', async () => {
    const hash = await hashPassword('pa$$word-with-$HOME-and-${X}');
    expect(hash).not.toContain('$');
    expect(hash).toMatch(STORED_FORMAT);
  });

  it('does not contain the password', () => {
    expect(stored).not.toContain(PASSWORD);
    expect(stored).not.toContain(Buffer.from(PASSWORD).toString('base64url'));
  });

  it('uses a new random salt each time', async () => {
    const again = await hashPassword(PASSWORD);
    const [, otherSalt, otherKey] = again.split(':');
    expect(otherSalt).not.toBe(salt);
    expect(otherKey).not.toBe(key);
    await expect(verifyPassword(PASSWORD, again)).resolves.toBe(true);
  });

  it('hashes and verifies a 6-character password, and rejects a 5-character one', async () => {
    const hash = await hashPassword('syn-06');
    expect(hash).toMatch(STORED_FORMAT);
    await expect(verifyPassword('syn-06', hash)).resolves.toBe(true);
    await expect(verifyPassword('syn-0', hash)).resolves.toBe(false);
    await expect((async () => hashPassword('syn-5'))()).rejects.toThrow();
  });

  it.each([0, 1, MIN_PASSWORD_LENGTH - 1, MAX_PASSWORD_LENGTH + 1, 10_000])('rejects a password of %i characters', async (length) => {
    await expect((async () => hashPassword('p'.repeat(length)))()).rejects.toThrow();
  });

  it.each([MIN_PASSWORD_LENGTH, MAX_PASSWORD_LENGTH])('accepts a password of %i characters, and it verifies', async (length) => {
    const password = 'p'.repeat(length);
    const hash = await hashPassword(password);
    expect(hash).toMatch(STORED_FORMAT);
    await expect(verifyPassword(password, hash)).resolves.toBe(true);
  });
});

describe('isPasswordHash', () => {
  it('accepts what hashPassword returns', () => {
    expect(isPasswordHash(stored)).toBe(true);
    expect(isPasswordHash(`scrypt:${SALT}:${KEY}`)).toBe(true);
  });

  it.each([
    ['an empty string', ''],
    ['a plain password', PASSWORD],
    ['the prefix alone', 'scrypt'],
    ['empty parts', 'scrypt::'],
    ['no key part', `scrypt:${SALT}`],
    ['an empty key', `scrypt:${SALT}:`],
    ['an empty salt', `scrypt::${KEY}`],
    ['no prefix', `${SALT}:${KEY}`],
    ['another algorithm name', `argon2:${SALT}:${KEY}`],
    ['$ separators', `scrypt$${SALT}$${KEY}`],
    ['a $ inside the key', `scrypt:${SALT}:$${KEY.slice(1)}`],
    ['a $ inside the salt', `scrypt:$${SALT.slice(1)}:${KEY}`],
    ['characters outside base64url', `scrypt:${SALT}:+/${KEY.slice(2)}`],
    ['padded standard base64', `scrypt:${SALT}:${Buffer.alloc(64, 0x22).toString('base64')}`],
    ['a space inside the key', `scrypt:${SALT}:${KEY.slice(0, 40)} ${KEY.slice(41)}`],
    ['a 32-byte key', `scrypt:${SALT}:${Buffer.alloc(32, 0x22).toString('base64url')}`],
    ['a 65-byte key', `scrypt:${SALT}:${Buffer.alloc(65, 0x22).toString('base64url')}`],
    ['an extra part', `scrypt:${SALT}:${KEY}:extra`],
    ['text before the prefix', `xscrypt:${SALT}:${KEY}`],
  ])('refuses %s', (_name, value) => {
    expect(isPasswordHash(value)).toBe(false);
  });
});

describe('verifyPassword', () => {
  it('is true for the right password', async () => {
    await expect(verifyPassword(PASSWORD, stored)).resolves.toBe(true);
  });

  it('works with a Hebrew password', async () => {
    const password = 'סיסמה-לבדיקה בלבד';
    const hash = await hashPassword(password);
    await expect(verifyPassword(password, hash)).resolves.toBe(true);
    await expect(verifyPassword('סיסמה-לבדיקה בלבך', hash)).resolves.toBe(false);
  });

  it.each([
    ['an empty one', ''],
    ['another one', 'another-passphrase-02'],
    ['a different case', PASSWORD.toUpperCase()],
    ['a prefix of it', PASSWORD.slice(0, -1)],
    ['it with one more character', `${PASSWORD}x`],
    ['it with a trailing space', `${PASSWORD} `],
    ['it with a leading space', ` ${PASSWORD}`],
  ])('is false for %s', async (_name, password) => {
    await expect(verifyPassword(password, stored)).resolves.toBe(false);
  });

  it('is false when the stored hash itself is offered as the password', async () => {
    await expect(verifyPassword(stored, stored)).resolves.toBe(false);
  });

  it('reads the whole password: the last of 200 characters counts', async () => {
    const hash = await hashPassword(`${'p'.repeat(199)}a`);
    await expect(verifyPassword(`${'p'.repeat(199)}b`, hash)).resolves.toBe(false);
  });

  it('is false when the salt or the key was changed', async () => {
    await expect(verifyPassword(PASSWORD, `scrypt:${altered(salt)}:${key}`)).resolves.toBe(false);
    await expect(verifyPassword(PASSWORD, `scrypt:${salt}:${altered(key)}`)).resolves.toBe(false);
  });

  // A verifier that derives as many bytes as the stored key holds would accept these.
  it.each([0, 2, 4, 22, 43, 84])('is false when the stored key is cut to %i characters', async (length) => {
    await expect(verifyPassword(PASSWORD, `scrypt:${salt}:${key.slice(0, length)}`)).resolves.toBe(false);
  });

  it('is false, without throwing, for a malformed stored value', async () => {
    const malformed = [
      '',
      PASSWORD,
      'scrypt',
      'scrypt:',
      'scrypt::',
      ':::',
      `scrypt:${salt}`,
      `scrypt::${key}`,
      `argon2:${salt}:${key}`,
      `scrypt$${salt}$${key}`,
      `scrypt:${salt}:${key}:extra`,
      `scrypt:${salt}:${key}AAAA`,
      `scrypt:${salt}:${'!'.repeat(86)}`,
      'x'.repeat(10_000),
    ];
    for (const value of malformed) {
      await expect(verifyPassword(PASSWORD, value), value.slice(0, 40)).resolves.toBe(false);
    }
  });

  it('is false for an over-long password without hashing it', async () => {
    kdf.calls = 0;
    await expect(verifyPassword('wrong-passphrase-03', stored)).resolves.toBe(false);
    // Control: the counter does see an ordinary check.
    expect(kdf.calls).toBeGreaterThan(0);

    kdf.calls = 0;
    await expect(verifyPassword('p'.repeat(MAX_PASSWORD_LENGTH + 1), stored)).resolves.toBe(false);
    await expect(verifyPassword('p'.repeat(10_000), stored)).resolves.toBe(false);
    expect(kdf.calls).toBe(0);
  });
});
