import type { Db } from '@/db/client';
import { logError } from '@/lib/log';
import type { SaveResult, SupplierInput } from '../contracts';
import { databaseErrorInfo, isQueryError } from '../db-error';
import { rateLimit } from '../rate-limit';
import type { SupplierFormState } from './actions';
import { createSupplier, updateSupplier } from './service';

/** The form's fields as submitted: raw strings, a missing field is ''. `website` is the honeypot. */
export type SupplierForm = {
  id: string;
  version: string;
  name: string;
  address: string;
  phone: string;
  editorName: string;
  website: string;
};

/** What the Server Action does next: leave (optionally refreshing the list), 404, or show the form again. */
export type SaveOutcome =
  | { kind: 'redirect'; to: string; revalidate: boolean }
  | { kind: 'not_found' }
  | { kind: 'state'; state: SupplierFormState };

/** Keeps the original stack's frames (the file/line trail) but not its first line, which can carry the query. */
function framesOf(error: Error): string {
  return (error.stack ?? '')
    .split('\n')
    .filter((line) => /^\s+at /.test(line))
    .join('\n');
}

/**
 * Logs a failed save. Drizzle's query errors carry the query and its parameters (the visitor's name, address,
 * phone and editor name) in their message, and so does anything that wraps one, whatever it wraps (even a
 * connection error). For those, and for the driver's own query errors, only a fixed message and the Postgres
 * code (when there is one) are logged, with the original stack frames. Any other error (a refused connection
 * outside a query, a timeout, a bug) has no parameters in it, so its own message and stack are logged.
 */
export function logSaveFailure(error: unknown): void {
  const info = databaseErrorInfo(error);
  const context = info === null ? {} : { code: info.code };
  if (isQueryError(error)) {
    const safe = new Error(info === null ? 'database query failed' : `database query failed (${info.code})`);
    safe.stack = `Error: ${safe.message}\n${error instanceof Error ? framesOf(error) : ''}`;
    logError('supplier.save_failed', safe, context);
    return;
  }
  logError('supplier.save_failed', error, context);
}

/**
 * The save path of the public write (D-016), apart from Next.js: a filled honeypot is dropped quietly,
 * then the caller is rate limited (spec §7), then the vendor is created (no `id`) or updated, and the
 * result is mapped to an outcome. A database failure is logged and becomes the `failed` state, carrying
 * the typed values and the version the visitor started from.
 */
export async function saveSupplier(
  db: Db,
  municipalityId: string,
  form: SupplierForm,
  clientKey: string,
  now: number,
): Promise<SaveOutcome> {
  const values: SupplierInput = { name: form.name, address: form.address, phone: form.phone, editorName: form.editorName };

  if (form.website !== '') return { kind: 'redirect', to: '/suppliers', revalidate: false };

  const version = Number(form.version);
  // Echoed in every state that shows the form again, so the next submit still names the version the visitor
  // started from (a re-render must never swap in a newer one and let a save overwrite someone else's edit).
  const submittedVersion = form.id !== '' && Number.isInteger(version) ? version : null;

  if (!rateLimit(clientKey, now)) return { kind: 'state', state: { status: 'rate_limited', values, version: submittedVersion } };

  let result: SaveResult;
  try {
    result =
      form.id === ''
        ? await createSupplier(db, municipalityId, values)
        : await updateSupplier(db, municipalityId, form.id, version, values);
  } catch (error) {
    logSaveFailure(error);
    return { kind: 'state', state: { status: 'failed', values, version: submittedVersion } };
  }

  if (result.ok) {
    return { kind: 'redirect', to: `/suppliers/${result.id}?${result.changed ? 'saved' : 'unchanged'}=1`, revalidate: true };
  }
  switch (result.reason) {
    case 'invalid':
      return { kind: 'state', state: { status: 'invalid', errors: result.errors, values, version: submittedVersion } };
    case 'duplicate':
      return { kind: 'state', state: { status: 'duplicate', existingId: result.existingId, values, version: submittedVersion } };
    case 'conflict':
      return { kind: 'state', state: { status: 'conflict', current: result.current, values } };
    case 'not_found':
      return { kind: 'not_found' };
  }
}
