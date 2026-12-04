import { revalidatePath } from 'next/cache';
import { logError } from '@/lib/log';
import type { LibraryUploadError } from '@/server/admin/library/validation';
import { databaseErrorInfo, isQueryError } from '@/server/db-error';
import { seeOther } from '@/server/files/upload-request';
import { withSavedFlash } from '@/server/saved-flash';

/** What the library's two upload routes share. */

export function text(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === 'string' ? value : '';
}

export function back(page: string, error: LibraryUploadError): Response {
  return seeOther(page, error);
}

/** To `page` once the public pages show the change, flagged for the toast. */
export function saved(page: string): Response {
  revalidatePath('/');
  revalidatePath('/library');
  return withSavedFlash(seeOther(page));
}

/** A failed write is logged and sends the admin back to `page`; nothing was added to the library. */
export async function guarded(page: string, save: () => Promise<Response>): Promise<Response> {
  try {
    return await save();
  } catch (error) {
    // A query error quotes its parameters, what was typed among them: only its code is logged.
    logError('library.upload.failed', isQueryError(error) ? new Error('database query failed') : error, {
      code: databaseErrorInfo(error)?.code ?? 'unknown',
    });
    return back(page, 'failed');
  }
}
