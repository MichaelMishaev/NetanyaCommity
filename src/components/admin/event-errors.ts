import { admin } from '@/locales/he/admin';
import type { EventErrorCode } from '@/server/contracts';

const t = admin.events.errors;

/** The text under a refused field. `limit` is that field's longest allowed length, for a field that has one. */
export function eventError(code: EventErrorCode | undefined, limit = 0): string | undefined {
  if (code === undefined) return undefined;
  return code === 'too_long' ? t.too_long(limit) : t[code];
}
