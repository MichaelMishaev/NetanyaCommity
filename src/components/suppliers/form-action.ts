'use server';

import { saveSupplierAction, type SupplierFormState } from '@/server/suppliers/actions';
import { createSupplierRevisionProof, verifySupplierRevisionProof } from '@/server/suppliers/revision-proof';
import { mergeConflictState, type VendorFormState } from './conflict-merge';
import { loadRevisionFields } from './data';
import { applyPick } from './read-form';

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === 'string' ? value : '';
}

/**
 * The vendor form's action: `saveSupplierAction`, and after a conflict, the FR-I1 merge, so "שמירה בכל זאת"
 * keeps the fields the visitor changed and takes the other save for the fields they left alone. It runs on the
 * server for both kinds of submit: with JavaScript (useActionState) and without it (a plain POST that renders
 * the page again), so nothing depends on state kept in the browser. Redirects and not-found pass through.
 */
export async function saveSupplierFormAction(prev: VendorFormState, formData: FormData): Promise<VendorFormState> {
  // Picking a type from the question saves nothing and does not count against the write limit.
  const picked = applyPick(formData);
  const state: SupplierFormState = picked ? { status: 'picking', ...picked } : await saveSupplierAction(prev, formData);
  const id = text(formData, 'id');
  const version = text(formData, 'version');
  const proof = text(formData, 'revisionProof');
  const verified = proof !== '' && verifySupplierRevisionProof(id, Number(version), proof);

  if (state.status !== 'conflict') return verified ? { ...state, revisionProof: proof } : state;

  const merged = verified
    ? await mergeConflictState(state, { id, version }, loadRevisionFields)
    : { ...state, merged: false };
  return { ...merged, revisionProof: createSupplierRevisionProof(state.current.id, state.current.version) };
}
