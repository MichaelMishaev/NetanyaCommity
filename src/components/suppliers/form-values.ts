import type { SupplierInput } from '@/server/contracts';

/** The form's fields as submitted: raw strings, a missing field is ''. `website` is the honeypot. */
export type SupplierForm = SupplierInput & { id: string; version: string; website: string };

/** The form's values without the fields that are about the request, as every state echoes them. */
export function inputOf(form: SupplierForm): SupplierInput {
  const { name, address, phone, note, editorName, categoryIds, newCategory, confirmedNewCategory } = form;
  return { name, address, phone, note, editorName, categoryIds, newCategory, confirmedNewCategory };
}
