import { LIBRARY_LIMITS } from '../../contracts';
import type { UploadCode } from '../../files/store';
import { clean } from '../../suppliers/validation';

export type LibraryErrorCode = 'required' | 'too_long' | 'invalid_choice';
export type LibraryErrors = Partial<Record<'title' | 'description' | 'fileId' | 'visible', LibraryErrorCode>>;
export type LibraryResult =
  | { ok: true; id: string; changed: boolean }
  | { ok: false; reason: 'invalid'; errors: LibraryErrors }
  | { ok: false; reason: 'not_found' };

/** Raw form strings, untrimmed. */
export type ItemInput = { title: string; description: string };
export type ItemFields = { title: string; description: string | null };

/**
 * Every `?error=` an upload address can answer with: the file's own codes, the new item's fields, and a body or a
 * save that failed.
 */
export type LibraryUploadError =
  | UploadCode
  | 'title_required'
  | 'title_too_long'
  | 'description_too_long'
  | 'duplicate'
  | 'withheld'
  | 'unreadable'
  | 'failed';

/** One line: cleaned of invisible and control characters, runs of white space made one space. */
function line(value: string): string {
  return clean(value).replace(/\s+/g, ' ').trim();
}

/** Every field's error at once. */
export function parseItemInput(
  input: ItemInput,
): { ok: true; fields: ItemFields } | { ok: false; errors: LibraryErrors } {
  const errors: LibraryErrors = {};

  const title = line(input.title);
  if (title === '') errors.title = 'required';
  else if (title.length > LIBRARY_LIMITS.title) errors.title = 'too_long';

  // A form sends CRLF line breaks.
  const description = clean(input.description).replace(/\r\n?/g, '\n').trim();
  if (description.length > LIBRARY_LIMITS.description) errors.description = 'too_long';

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, fields: { title, description: description === '' ? null : description } };
}
