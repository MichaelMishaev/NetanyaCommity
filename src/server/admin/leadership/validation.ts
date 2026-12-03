import { clean } from '../../suppliers/validation';
import { LEADERSHIP_LIMITS, type MemberErrorCode, type MemberErrors, type MemberInput } from '../../contracts';

const FIELDS = ['fullName', 'positionTitle'] as const;
const ISO_DAY = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;

/** Cleaned of invisible and control characters as vendor input is, trimmed, then checked. */
export function parseMemberInput(
  input: MemberInput,
): { ok: true; fields: MemberInput } | { ok: false; errors: MemberErrors } {
  const fields: MemberInput = { fullName: '', positionTitle: '' };
  const errors: MemberErrors = {};
  for (const field of FIELDS) {
    const value = clean(input[field]).trim();
    fields[field] = value;
    if (value === '') errors[field] = 'required';
    else if (value.length > LEADERSHIP_LIMITS[field]) errors[field] = 'too_long';
  }
  return Object.keys(errors).length === 0 ? { ok: true, fields } : { ok: false, errors };
}

/** A real day, `YYYY-MM-DD`. Year 0 does not exist in the database. */
function isRealDay(value: string): boolean {
  if (!ISO_DAY.test(value) || value.startsWith('0000')) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

/** The day a membership ended: real, not after `today` (Israel), and not before its start when that is known. */
export function parseEndDate(
  value: string,
  today: string,
  effectiveFrom: string | null,
): { ok: true; date: string } | { ok: false; code: Exclude<MemberErrorCode, 'too_long'> } {
  if (value === '') return { ok: false, code: 'required' };
  if (!isRealDay(value)) return { ok: false, code: 'invalid_date' };
  if (value > today) return { ok: false, code: 'future_date' };
  if (effectiveFrom !== null && value < effectiveFrom) return { ok: false, code: 'before_start' };
  return { ok: true, date: value };
}
