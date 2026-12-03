import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

// The owner's rule (D-031).
export const MIN_PASSWORD_LENGTH = 6;
export const MAX_PASSWORD_LENGTH = 200;

const SALT_BYTES = 16;
const KEY_BYTES = 64;
// One of OWASP's scrypt settings, the one using 32 MiB: at most four run at once (Node's thread pool), so a
// burst of guesses cannot exhaust a small instance's memory.
const COST = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 } as const;

/** `scrypt:<salt>:<64-byte key>`, base64url. No `$`: Next would expand it in an env file. */
const STORED_FORMAT = /^scrypt:([A-Za-z0-9_-]+):([A-Za-z0-9_-]{86})$/;

function derive(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, KEY_BYTES, COST, (error, key) => (error ? reject(error) : resolve(key)));
  });
}

export function isPasswordHash(value: string): boolean {
  return STORED_FORMAT.test(value);
}

export async function hashPassword(password: string): Promise<string> {
  if (password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
    throw new Error(`The password must have ${MIN_PASSWORD_LENGTH} to ${MAX_PASSWORD_LENGTH} characters`);
  }
  const salt = randomBytes(SALT_BYTES);
  const key = await derive(password, salt);
  return `scrypt:${salt.toString('base64url')}:${key.toString('base64url')}`;
}

/** False for a wrong password, an over-long one (never hashed) or a malformed stored value. */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  if (password.length > MAX_PASSWORD_LENGTH) return false;
  const match = STORED_FORMAT.exec(stored);
  if (!match?.[1] || !match[2]) return false;
  const expected = Buffer.from(match[2], 'base64url');
  const actual = await derive(password, Buffer.from(match[1], 'base64url'));
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
