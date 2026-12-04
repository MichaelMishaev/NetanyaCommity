'use server';

import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { notFound, redirect, unstable_rethrow } from 'next/navigation';
import { getDb } from '@/db/client';
import { inputOf } from '@/components/suppliers/form-values';
import { readSupplierForm } from '@/components/suppliers/read-form';
import type { FieldErrors, Supplier, SupplierInput } from '../contracts';
import { resolveMunicipality } from '../municipality';
import { clientKey } from '../rate-limit';
import { logSaveFailure, saveSupplier, type SaveOutcome } from './save';

export type SupplierFormState =
  | { status: 'idle' }
  | { status: 'invalid'; errors: FieldErrors; values: SupplierInput; version: number | null }
  | { status: 'duplicate'; existingId: string | null; values: SupplierInput; version: number | null }
  | { status: 'conflict'; current: Supplier; values: SupplierInput }
  | { status: 'rate_limited'; values: SupplierInput; version: number | null }
  /** A new type needs the visitor's word that it does not exist yet. */
  | { status: 'confirm_category'; name: string; values: SupplierInput; version: number | null }
  /** Back from that question with an existing type, or none: nothing was saved. */
  | { status: 'picking'; values: SupplierInput; version: number | null }
  | { status: 'failed'; values: SupplierInput; version: number | null };

/**
 * Creates (no `id` in the form) or updates a vendor. Open to everyone (D-016). The save itself (honeypot, rate
 * limit, validation, write) is `saveSupplier`; this reads the request, then redirects or returns the form
 * state. `redirect()` and `notFound()` throw by design, so they are never inside a try.
 */
export async function saveSupplierAction(_prev: SupplierFormState, formData: FormData): Promise<SupplierFormState> {
  const form = readSupplierForm(formData);
  const key = clientKey(await headers());

  let outcome: SaveOutcome;
  try {
    const db = getDb();
    const { id: municipalityId } = await resolveMunicipality(db);
    outcome = await saveSupplier(db, municipalityId, form, key, Date.now());
  } catch (error) {
    // Next's own control-flow errors must pass through; anything else is logged and shown inline.
    unstable_rethrow(error);
    logSaveFailure(error);
    return {
      status: 'failed',
      values: inputOf(form),
      version: form.id !== '' && Number.isInteger(Number(form.version)) ? Number(form.version) : null,
    };
  }

  switch (outcome.kind) {
    case 'redirect':
      if (outcome.revalidate) revalidatePath('/suppliers');
      redirect(outcome.to);
    case 'not_found':
      notFound();
    case 'state':
      return outcome.state;
  }
}
