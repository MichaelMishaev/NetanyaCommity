import { createHmac, timingSafeEqual } from 'node:crypto';
import type { AdminConfig } from './config';

export const SESSION_COOKIE = 'admin_session';
export const SESSION_MS = 12 * 60 * 60 * 1000;

const EXPIRY = /^[0-9]{1,15}$/;

/** The key depends on the password hash too, so changing the password ends every session. */
function sign(expiry: string, config: AdminConfig): string {
  const key = createHmac('sha256', config.sessionSecret).update(config.passwordHash).digest();
  return createHmac('sha256', key).update(expiry).digest('base64url');
}

/** `<expiry in ms>.<signature>`. Nothing is stored on the server (D-030). */
export function createSessionToken(config: AdminConfig, nowMs: number): string {
  const expiry = String(nowMs + SESSION_MS);
  return `${expiry}.${sign(expiry, config)}`;
}

export function verifySessionToken(token: string | undefined, config: AdminConfig, nowMs: number): boolean {
  const [expiry, signature, ...rest] = (token ?? '').split('.');
  if (expiry === undefined || signature === undefined || rest.length > 0 || !EXPIRY.test(expiry)) return false;
  const expected = Buffer.from(sign(expiry, config));
  const given = Buffer.from(signature);
  return given.length === expected.length && timingSafeEqual(given, expected) && nowMs < Number(expiry);
}
