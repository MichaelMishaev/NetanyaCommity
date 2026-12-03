import { admin } from '@/locales/he/admin';
import { LEADERSHIP_LIMITS, type SchoolErrorCode } from '@/server/contracts';

const t = admin.leadership.errors;

/** The text under a refused field. `limit` is that field's longest allowed length. */
export function schoolError(code: SchoolErrorCode | undefined, limit: number = LEADERSHIP_LIMITS.fullName): string | undefined {
  if (code === undefined) return undefined;
  if (code === 'duplicate') return admin.schools.duplicate;
  return code === 'too_long' ? t.too_long(limit) : t[code];
}
