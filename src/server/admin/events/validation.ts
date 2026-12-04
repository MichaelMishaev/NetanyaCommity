import { israelToUtc } from '@/lib/israel-time';
import { EVENT_LIMITS, type EventErrors, type EventInput } from '../../contracts';
import { clean } from '../../suppliers/validation';

export type EventFields = { title: string; startsAt: Date; place: string | null; description: string | null };

/** A `datetime-local` value. Browsers may add seconds, which an event does not keep. */
const LOCAL = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(?::\d{2}(?:\.\d+)?)?$/;

/** Cleaned of invisible and control characters as vendor input is, then trimmed. A form sends CRLF line breaks. */
function text(value: string): string {
  return clean(value).replace(/\r\n?/g, '\n').trim();
}

/** Every field's error at once. */
export function parseEventInput(
  input: EventInput,
): { ok: true; fields: EventFields } | { ok: false; errors: EventErrors } {
  const errors: EventErrors = {};

  const title = text(input.title);
  if (title === '') errors.title = 'required';
  else if (title.length > EVENT_LIMITS.title) errors.title = 'too_long';

  const optional = (field: 'place' | 'description'): string | null => {
    const value = text(input[field]);
    if (value.length > EVENT_LIMITS[field]) errors[field] = 'too_long';
    return value === '' ? null : value;
  };
  const place = optional('place');
  const description = optional('description');

  const [, date = '', time = ''] = LOCAL.exec(input.startsAt) ?? [];
  // Null also for a wall time the spring clock change skips.
  const startsAt = israelToUtc(date, time);
  if (input.startsAt === '') errors.startsAt = 'required';
  else if (!startsAt) errors.startsAt = 'invalid_date';

  if (Object.keys(errors).length > 0 || !startsAt) return { ok: false, errors };
  return { ok: true, fields: { title, startsAt, place, description } };
}
