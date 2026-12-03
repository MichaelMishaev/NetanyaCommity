'use server';

import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { notFound, redirect, unstable_rethrow } from 'next/navigation';
import { getDb } from '@/db/client';
import type { FieldErrors, Supplier, SupplierInput } from '../contracts';
import { resolveMunicipality } from '../municipality';
import { clientKey } from '../rate-limit';
import { logSaveFailure, saveSupplier, type SaveOutcome, type SupplierForm } from './save';

export type SupplierFormState =
  | { status: 'idle' }
  | { status: 'invalid'; errors: FieldErrors; values: SupplierInput; version: number | null }
  | { status: 'duplicate'; existingId: string | null; values: SupplierInput; version: number | null }
  | { status: 'conflict'; current: Supplier; values: SupplierInput }
  | { status: 'rate_limited'; values: SupplierInput; version: number | null }
  | { status: 'failed'; values: SupplierInput; version: number | null };

/** A form value as text; a missing field or a file is empty text (validation then says what is wrong). */
function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === 'string' ? value : '';
}

/**
 * Creates (no `id` in the form) or updates a vendor. Open to everyone (D-016). The save itself (honeypot, rate
 * limit, validation, write) is `saveSupplier`; this reads the request, then redirects or returns the form
 * state. `redirect()` and `notFound()` throw by design, so they are never inside a try.
 */
export async function saveSupplierAction(_prev: SupplierFormState, formData: FormData): Promise<SupplierFormState> {
  const form: SupplierForm = {
    id: text(formData, 'id'),
    version: text(formData, 'version'),
    name: text(formData, 'name'),
    address: text(formData, 'address'),
    phone: text(formData, 'phone'),
    editorName: text(formData, 'editorName'),
    website: text(formData, 'website'),
  };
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
      values: { name: form.name, address: form.address, phone: form.phone, editorName: form.editorName },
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
