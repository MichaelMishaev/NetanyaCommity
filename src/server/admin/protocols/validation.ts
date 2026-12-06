import { PROTOCOL_LIMITS } from '../../contracts';
import type { UploadCode } from '../../files/store';
import { clean } from '../../suppliers/validation';

/**
 * `body.required`: neither text nor a file. `too_long`: the text or the title. `invalid_choice`: a file that is not
 * the municipality's. `date.invalid`: not a day of the calendar.
 */
export type ProtocolErrors = {
  title?: 'required' | 'too_long';
  date?: 'required' | 'invalid';
  body?: 'required' | 'too_long';
  file?: 'invalid_choice';
};

/**
 * The `?error=` codes of the protocol upload route: the file's own (`too_large` is also a whole request over the
 * limit), then the protocol's. `required`: neither text nor a file. `unreadable`: not a readable form.
 * `failed`: the server could not save.
 */
export type ProtocolUploadError =
  | UploadCode
  | 'required'
  | 'body_too_long'
  | 'title_required'
  | 'title_too_long'
  | 'date_required'
  | 'date_invalid'
  | 'conflict'
  | 'unreadable'
  | 'failed';

/** The short text saying what the protocol is: cleaned, one line, trimmed; at least one character. */
export function parseProtocolTitle(
  value: string | null,
): { ok: true; title: string } | { ok: false; errors: ProtocolErrors } {
  const title = clean(value ?? '').replace(/\s+/g, ' ').trim();
  if (title === '') return { ok: false, errors: { title: 'required' } };
  if (title.length > PROTOCOL_LIMITS.title) return { ok: false, errors: { title: 'too_long' } };
  return { ok: true, title };
}

/** The day as a form's date field sends it: `YYYY-MM-DD`, and a day that exists. */
export function parseProtocolDate(
  value: string | null,
): { ok: true; date: string } | { ok: false; errors: ProtocolErrors } {
  const date = (value ?? '').trim();
  if (date === '') return { ok: false, errors: { date: 'required' } };
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (match) {
    const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
    const real = new Date(Date.UTC(year, month - 1, day));
    if (real.getUTCFullYear() === year && real.getUTCMonth() === month - 1 && real.getUTCDate() === day) {
      return { ok: true, date };
    }
  }
  return { ok: false, errors: { date: 'invalid' } };
}

/**
 * The text as stored: cleaned of invisible and control characters, line breaks kept (a form sends CRLF),
 * trimmed; blank is null.
 */
export function parseProtocolBody(
  value: string | null,
): { ok: true; body: string | null } | { ok: false; errors: ProtocolErrors } {
  const body = clean(value ?? '').replace(/\r\n?/g, '\n').trim();
  if (body.length > PROTOCOL_LIMITS.body) return { ok: false, errors: { body: 'too_long' } };
  return { ok: true, body: body === '' ? null : body };
}

/** The version a form was showing. Empty: none yet. Anything but a version number matches none: a conflict. */
export function parseShownVersion(value: string): number | null {
  if (value === '') return null;
  return /^[1-9][0-9]{0,8}$/.test(value) ? Number(value) : 0;
}
