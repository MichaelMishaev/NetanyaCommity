import { clean } from '../../suppliers/validation';
import { SCHOOL_LIMITS, type SchoolErrors } from '../../contracts';

/** Cleaned of invisible and control characters as vendor input is, trimmed, then checked. */
export function parseSchoolName(value: string): { ok: true; name: string } | { ok: false; errors: SchoolErrors } {
  const name = clean(value).trim();
  if (name === '') return { ok: false, errors: { name: 'required' } };
  if (name.length > SCHOOL_LIMITS.name) return { ok: false, errors: { name: 'too_long' } };
  return { ok: true, name };
}
