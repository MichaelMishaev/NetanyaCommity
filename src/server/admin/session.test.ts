import { describe, expect, it } from 'vitest';
import type { AdminConfig } from './config';
import { SESSION_COOKIE, SESSION_MS, createSessionToken, verifySessionToken } from './session';

/** Synthetic values in the stored format; no real password or secret is behind them. */
const hashOf = (fill: number): string =>
  `scrypt:${Buffer.alloc(16, fill).toString('base64url')}:${Buffer.alloc(64, fill + 1).toString('base64url')}`;

const config: AdminConfig = { passwordHash: hashOf(0x11), sessionSecret: 'synthetic-session-secret-for-tests-0001' };
const T0 = 1_800_000_000_000;
const EXPIRY = T0 + SESSION_MS;

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** Another character whose high bits differ, so a lenient decoder cannot read it as the same bytes. */
function otherChar(char: string): string {
  const index = ALPHABET.indexOf(char);
  if (index === -1) return char === 'x' ? 'y' : 'x';
  return ALPHABET.charAt(index ^ 32);
}

const replaceAt = (value: string, at: number, char: string): string => `${value.slice(0, at)}${char}${value.slice(at + 1)}`;

const accepted = (tokens: string[]): string[] => tokens.filter((token) => verifySessionToken(token, config, T0));

const differences = (a: string, b: string): number =>
  a.length === b.length ? [...a].filter((char, i) => char !== b[i]).length : Number.POSITIVE_INFINITY;

describe('session constants', () => {
  it('names the cookie and lasts 12 hours', () => {
    expect(SESSION_COOKIE).toBe('admin_session');
    expect(SESSION_MS).toBe(12 * 60 * 60 * 1000);
  });
});

describe('a genuine token', () => {
  const token = createSessionToken(config, T0);

  it('is valid from creation until just before its expiry', () => {
    expect(verifySessionToken(token, config, T0)).toBe(true);
    expect(verifySessionToken(token, config, T0 + SESSION_MS / 2)).toBe(true);
    expect(verifySessionToken(token, config, EXPIRY - 1)).toBe(true);
  });

  it('is refused at its expiry and after it', () => {
    expect(verifySessionToken(token, config, EXPIRY)).toBe(false);
    expect(verifySessionToken(token, config, EXPIRY + 1)).toBe(false);
    expect(verifySessionToken(token, config, EXPIRY + 365 * 24 * 60 * 60 * 1000)).toBe(false);
  });

  it('follows the time passed in, not the machine clock', () => {
    for (const now of [1_000_000_000_000, 4_000_000_000_000]) {
      const dated = createSessionToken(config, now);
      expect(verifySessionToken(dated, config, now + SESSION_MS - 1)).toBe(true);
      expect(verifySessionToken(dated, config, now + SESSION_MS)).toBe(false);
    }
  });

  it('is still valid with an equal copy of the configuration', () => {
    expect(verifySessionToken(token, { ...config }, T0)).toBe(true);
  });

  it('does not carry the secret or the password hash', () => {
    const [, salt = '', key = ''] = config.passwordHash.split(':');
    expect(token).not.toContain(config.sessionSecret);
    expect(token).not.toContain(Buffer.from(config.sessionSecret).toString('base64url'));
    expect(token).not.toContain(config.passwordHash);
    expect(token).not.toContain(salt);
    expect(token).not.toContain(key);
  });
});

describe('a token under other configuration', () => {
  const token = createSessionToken(config, T0);

  it('is refused after the password hash changes', () => {
    expect(verifySessionToken(token, { ...config, passwordHash: hashOf(0x33) }, T0)).toBe(false);
  });

  it('is refused after the secret changes', () => {
    expect(verifySessionToken(token, { ...config, sessionSecret: 'synthetic-session-secret-for-tests-0002' }, T0)).toBe(false);
  });

  it('is refused when it was signed by someone who has only one of the two', () => {
    const guessedSecret = createSessionToken({ ...config, sessionSecret: 'attacker-guess-'.repeat(3) }, T0);
    const guessedHash = createSessionToken({ ...config, passwordHash: hashOf(0x55) }, T0);
    expect(accepted([guessedSecret, guessedHash])).toEqual([]);
  });
});

describe('a token that is not genuine', () => {
  const token = createSessionToken(config, T0);

  it('is refused when missing or empty', () => {
    expect(verifySessionToken(undefined, config, T0)).toBe(false);
    expect(verifySessionToken('', config, T0)).toBe(false);
  });

  it('is refused, without throwing, when malformed or unsigned', () => {
    const malformed = [
      ' ',
      '.',
      '..',
      ':',
      'abc',
      'true',
      'null',
      'undefined',
      'a.b',
      'a.b.c',
      'שלום',
      '%ZZ',
      String(EXPIRY),
      `${EXPIRY}.`,
      `.${EXPIRY}`,
      `${EXPIRY}.AAAA`,
      `${EXPIRY}.${'A'.repeat(43)}`,
      `${EXPIRY}.${'0'.repeat(64)}`,
      `v1.${EXPIRY}.${'A'.repeat(43)}`,
      Buffer.from(JSON.stringify({ exp: EXPIRY })).toString('base64url'),
      'x'.repeat(10_000),
    ];
    expect(accepted(malformed)).toEqual([]);
  });

  it('is refused when any one character is changed', () => {
    expect(accepted([...token].map((char, i) => replaceAt(token, i, otherChar(char))))).toEqual([]);
  });

  it('is refused when any digit is changed to another digit', () => {
    // A step of 4 or more changes the high bits of a base64url character, so this is safe at every position.
    const changed = [...token].flatMap((char, i) => (/[0-9]/.test(char) ? [replaceAt(token, i, String((Number(char) + 4) % 10))] : []));
    expect(accepted(changed)).toEqual([]);
  });

  it('is refused when cut short at either end', () => {
    const cut = Array.from({ length: token.length - 1 }, (_, i) => [token.slice(0, i + 1), token.slice(i + 1)]).flat();
    expect(accepted(cut)).toEqual([]);
  });

  it('is refused with anything added to it', () => {
    expect(
      accepted([`${token}AAAA`, `${token}.AAAA`, `${token}${token}`, `${token}.${token}`, `9${token}`, `AAAA.${token}`]),
    ).toEqual([]);
  });

  it('is refused when pieced together from two genuine tokens', () => {
    const later = createSessionToken(config, T0 + 7_777_777);
    const mixed: string[] = [];
    for (let i = 1; i < Math.min(token.length, later.length); i += 1) {
      mixed.push(token.slice(0, i) + later.slice(i), later.slice(0, i) + token.slice(i));
    }
    // One-character differences are covered above.
    expect(accepted(mixed.filter((m) => differences(m, token) > 1 && differences(m, later) > 1))).toEqual([]);
  });
});
