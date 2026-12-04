import type { SupplierInput } from '@/server/contracts';
import { inputOf, type SupplierForm } from './form-values';

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === 'string' ? value : '';
}

/** The vendor form as submitted: a missing field or a file is empty text; every tick of a type is kept. */
export function readSupplierForm(formData: FormData): SupplierForm {
  return {
    id: text(formData, 'id'),
    version: text(formData, 'version'),
    name: text(formData, 'name'),
    address: text(formData, 'address'),
    phone: text(formData, 'phone'),
    note: text(formData, 'note'),
    editorName: text(formData, 'editorName'),
    categoryIds: formData.getAll('categoryIds').filter((value): value is string => typeof value === 'string'),
    newCategory: text(formData, 'newCategory'),
    confirmedNewCategory: text(formData, 'confirmedNewCategory'),
    website: text(formData, 'website'),
  };
}

/**
 * The answer to "are you sure this type does not exist?" when it was not "yes": picking an existing type ticks
 * it and drops the new name; an empty pick goes back to the form as it was. Null on any other submit.
 */
export function applyPick(formData: FormData): { values: SupplierInput; version: number | null } | null {
  const pick = formData.get('pickCategory');
  if (typeof pick !== 'string') return null;
  const form = readSupplierForm(formData);
  const { id, version } = form;
  const values = inputOf(form);
  const number = Number(version);
  return {
    values: pick === '' ? values : { ...values, categoryIds: [...new Set([...values.categoryIds, pick])], newCategory: '' },
    version: id !== '' && Number.isInteger(number) ? number : null,
  };
}
