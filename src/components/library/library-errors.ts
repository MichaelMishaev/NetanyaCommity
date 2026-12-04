import { libraryAdmin } from '@/locales/he/library';
import type { LibraryErrorCode, LibraryUploadError } from '@/server/admin/library/validation';

const t = libraryAdmin.errors;

/** The text under a refused field. `limit` is that field's longest allowed length, for a field that has one. */
export function libraryError(code: LibraryErrorCode | undefined, limit = 0): string | undefined {
  if (code === undefined) return undefined;
  return code === 'too_long' ? t.too_long(limit) : t[code];
}

// Every code has its text, or this does not compile.
const UPLOAD: Record<LibraryUploadError, string> = libraryAdmin.uploadErrors;

/** The text for an upload address's `?error=`. The address can be typed by hand: an unknown code reads as a failure. */
export function uploadError(code: string | string[] | undefined): string | undefined {
  if (code === undefined) return undefined;
  return typeof code === 'string' && Object.hasOwn(UPLOAD, code) ? UPLOAD[code as LibraryUploadError] : UPLOAD.failed;
}
