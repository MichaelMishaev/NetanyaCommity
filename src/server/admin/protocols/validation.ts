import { PROTOCOL_LIMITS } from '../../contracts';
import type { UploadCode } from '../../files/store';
import { clean } from '../../suppliers/validation';

/**
 * `required`: neither text nor a file. `too_long`: the text. `invalid_choice`: a file that is not the
 * municipality's.
 */
export type ProtocolErrors = { body?: 'required' | 'too_long'; file?: 'invalid_choice' };

/**
 * The `?error=` codes of the protocol upload route: the file's own (`too_large` is also a whole request over the
 * limit), then the protocol's. `required`: neither text nor a file. `unreadable`: not a readable form.
 * `failed`: the server could not save.
 */
export type ProtocolUploadError =
  | UploadCode
  | 'required'
  | 'body_too_long'
  | 'conflict'
  | 'cancelled'
  | 'unreadable'
  | 'failed';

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
