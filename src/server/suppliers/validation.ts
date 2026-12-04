import { z } from 'zod';
import { removeInvisible } from '@/lib/name-key';
import { normalizeIsraeliPhone } from '@/lib/phone';
import {
  SUPPLIER_LIMITS,
  type FieldErrorCode,
  type FieldErrors,
  type SupplierFields,
  type SupplierInput,
} from '../contracts';

const FIELD_ERROR_CODES: readonly FieldErrorCode[] = ['required', 'too_long', 'invalid_phone'];
const FIELDS = ['name', 'address', 'phone', 'note', 'editorName', 'newCategory'] as const;

function isFieldErrorCode(value: string): value is FieldErrorCode {
  return (FIELD_ERROR_CODES as readonly string[]).includes(value);
}

function isField(value: unknown): value is (typeof FIELDS)[number] {
  return typeof value === 'string' && (FIELDS as readonly string[]).includes(value);
}

/**
 * Removed from every field before trimming and before any check, so neither the stored value nor its
 * duplicate key carries them:
 * - invisible and blank-looking characters (`removeInvisible`, shared with `nameKey`): a name of only these
 *   would look blank, and a name with them would look like an existing one;
 * - control characters (Cc) other than tab, line feed and carriage return, which trimming handles. Postgres
 *   rejects NUL outright.
 */
const CONTROL = /(?![\t\n\r])\p{Cc}/gu;

export function clean(value: string): string {
  return removeInvisible(value).replace(CONTROL, '');
}

/** Cleaned of invisible characters and trimmed; the limit applies after that; blank becomes null. */
const optionalText = (max: number) =>
  z
    .string()
    .overwrite(clean)
    .trim()
    .max(max, { error: 'too_long' satisfies FieldErrorCode })
    .transform((value) => (value === '' ? null : value));

const textFields = {
  name: z
    .string()
    .overwrite(clean)
    .trim()
    .min(1, { error: 'required' satisfies FieldErrorCode })
    .max(SUPPLIER_LIMITS.name, { error: 'too_long' satisfies FieldErrorCode }),
  address: optionalText(SUPPLIER_LIMITS.address),
  phone: optionalText(SUPPLIER_LIMITS.phone).transform((value, ctx) => {
    if (value === null) return null;
    const canonical = normalizeIsraeliPhone(value);
    if (canonical === null) {
      ctx.addIssue({ code: 'custom', message: 'invalid_phone' satisfies FieldErrorCode });
      return z.NEVER;
    }
    return canonical;
  }),
  note: optionalText(SUPPLIER_LIMITS.note),
  editorName: optionalText(SUPPLIER_LIMITS.editorName),
};

const fieldsSchema = z.object(textFields);
const supplierInputSchema = z.object({
  ...textFields,
  newCategory: optionalText(SUPPLIER_LIMITS.category),
});

function errorsOf(issues: readonly z.core.$ZodIssue[]): FieldErrors {
  const errors: FieldErrors = {};
  for (const issue of issues) {
    const field = issue.path[0];
    // Every issue these schemas can raise carries one of our codes on a known field; anything else is a bug.
    if (!isField(field) || !isFieldErrorCode(issue.message)) {
      throw new Error(`Unexpected supplier validation issue: ${issue.code} at ${String(field)}`);
    }
    errors[field] ??= issue.message;
  }
  return errors;
}

/** The text fields alone, without the type rule: for seeded and imported rows. */
export function parseSupplierFields(
  input: Pick<SupplierInput, 'name' | 'address' | 'phone' | 'note' | 'editorName'>,
): { ok: true; fields: SupplierFields; editorName: string | null } | { ok: false; errors: FieldErrors } {
  const parsed = fieldsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, errors: errorsOf(parsed.error.issues) };
  const { name, address, phone, note, editorName } = parsed.data;
  return { ok: true, fields: { name, address, phone, note }, editorName };
}

/** A visitor's form. Whether the type ids exist, and whether a new name needs asking about, is the save's job. */
export function parseSupplierInput(input: SupplierInput):
  | {
      ok: true; fields: SupplierFields; categoryIds: string[]; newCategory: string | null;
      confirmedNewCategory: string | null; editorName: string | null;
    }
  | { ok: false; errors: FieldErrors } {
  const parsed = supplierInputSchema.safeParse(input);
  const errors = parsed.success ? {} : errorsOf(parsed.error.issues);

  const categoryIds = [...new Set(input.categoryIds)];
  const hasNew = clean(input.newCategory).trim() !== '';
  const chosen = categoryIds.length + (hasNew ? 1 : 0);
  if (chosen === 0) errors.categories = 'required';
  else if (chosen > SUPPLIER_LIMITS.categoriesPerSupplier) errors.categories = 'too_many';

  if (!parsed.success || errors.categories !== undefined) return { ok: false, errors };
  const { name, address, phone, note, editorName, newCategory } = parsed.data;
  const confirmedNewCategory = clean(input.confirmedNewCategory).trim();
  return {
    ok: true,
    fields: { name, address, phone, note },
    categoryIds,
    newCategory,
    confirmedNewCategory: confirmedNewCategory === '' ? null : confirmedNewCategory,
    editorName,
  };
}
