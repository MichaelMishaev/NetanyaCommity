import { normalizeIsraeliPhone } from '@/lib/phone';
import type { SupplierField, SupplierFields, SupplierInput } from '@/server/contracts';
import type { SupplierFormState } from '@/server/suppliers/actions';

const FIELDS: readonly SupplierField[] = ['name', 'address', 'phone'];

type ConflictState = Extract<SupplierFormState, { status: 'conflict' }>;

/**
 * The vendor form's state: the save's `SupplierFormState`, where a conflict also says whether the FR-I1 merge
 * was done (`merged`), so the form never claims the untouched fields were updated when it fell back.
 */
export type VendorFormState =
  (Exclude<SupplierFormState, ConflictState> | (ConflictState & { merged: boolean })) & { revisionProof?: string };

/** A stored value as the form shows it: a missing one is empty. */
export function asFormValue(value: string | null): string {
  return value ?? '';
}

/**
 * Whether two form values mean the same: equal once trimmed (the save trims too), and for the phone, the same
 * number however it is written ("+972 9 123 4567" is "09-1234567").
 */
function sameValue(field: SupplierField, a: string, b: string): boolean {
  const left = a.trim();
  const right = b.trim();
  if (left === right) return true;
  if (field !== 'phone') return false;
  const phone = normalizeIsraeliPhone(left);
  return phone !== null && phone === normalizeIsraeliPhone(right);
}

/**
 * FR-I1: what the form shows after a conflict, so "שמירה בכל זאת" never reverts someone else's save. A field
 * the visitor left as they loaded it (`base`, the version they started from) takes the value stored now; a
 * field they changed keeps their value. The editor name is always theirs.
 */
export function mergeAfterConflict(base: SupplierFields, typed: SupplierInput, current: SupplierFields): SupplierInput {
  const merged: SupplierInput = { ...typed };
  for (const field of FIELDS) {
    if (sameValue(field, typed[field], asFormValue(base[field]))) merged[field] = asFormValue(current[field]);
  }
  return merged;
}

/** The fields whose value in the form differs from the stored one, in form order. */
export function fieldsDifferingFromCurrent(values: SupplierInput, current: SupplierFields): SupplierField[] {
  return FIELDS.filter((field) => !sameValue(field, values[field], asFormValue(current[field])));
}

/**
 * Applies `mergeAfterConflict` to a conflict returned by the save. The version the visitor started from is
 * the one their form submitted (it survives every round trip, with or without JavaScript), and its values are
 * that revision of the history, read by `loadBase`. Without them (no id, a bad version, a failed read), the
 * typed values stay as they are, `merged` is false, and the form still marks every field that differs from the
 * stored value. Every other state passes through.
 */
export async function mergeConflictState(
  state: SupplierFormState,
  submitted: { id: string; version: string },
  loadBase: (id: string, version: number) => Promise<SupplierFields | null>,
): Promise<VendorFormState> {
  if (state.status !== 'conflict') return state;
  const version = Number(submitted.version);
  if (submitted.id === '' || submitted.version.trim() === '' || !Number.isInteger(version) || version < 1) {
    return { ...state, merged: false };
  }
  const base = await loadBase(submitted.id, version);
  return base
    ? { ...state, values: mergeAfterConflict(base, state.values, state.current), merged: true }
    : { ...state, merged: false };
}
