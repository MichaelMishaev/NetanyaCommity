import { isPasswordHash } from './password';

export type AdminConfig = { passwordHash: string; sessionSecret: string };

const MIN_SECRET_LENGTH = 32;

/**
 * The admin's sign-in settings from server configuration (D-002). Null when either is missing or malformed:
 * then nobody can sign in and no session is accepted.
 */
export function readAdminConfig(env: Record<string, string | undefined>): AdminConfig | null {
  const passwordHash = env.ADMIN_PASSWORD_HASH;
  const sessionSecret = env.ADMIN_SESSION_SECRET;
  if (passwordHash === undefined || !isPasswordHash(passwordHash)) return null;
  if (sessionSecret === undefined || sessionSecret.length < MIN_SECRET_LENGTH) return null;
  return { passwordHash, sessionSecret };
}
