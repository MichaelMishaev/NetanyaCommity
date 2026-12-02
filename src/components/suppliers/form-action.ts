'use server';

import { saveSupplierAction } from '@/server/suppliers/actions';
import { mergeConflictState, type VendorFormState } from './conflict-merge';
import { loadRevisionFields } from './data';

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
  const state = await saveSupplierAction(prev, formData);
  return mergeConflictState(state, { id: text(formData, 'id'), version: text(formData, 'version') }, loadRevisionFields);
}
