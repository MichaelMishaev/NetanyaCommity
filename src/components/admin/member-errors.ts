import { admin } from '@/locales/he/admin';
import { LEADERSHIP_LIMITS, type MemberErrorCode } from '@/server/contracts';

const t = admin.leadership.errors;

export function memberError(code: MemberErrorCode | undefined): string | undefined {
  if (code === undefined) return undefined;
  // Both text fields share one limit.
  return code === 'too_long' ? t.too_long(LEADERSHIP_LIMITS.fullName) : t[code];
}
