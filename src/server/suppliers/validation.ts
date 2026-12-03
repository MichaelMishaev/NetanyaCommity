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
const FIELDS = ['name', 'address', 'phone', 'editorName'] as const;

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

const supplierInputSchema = z.object({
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
  editorName: optionalText(SUPPLIER_LIMITS.editorName),
});

export function parseSupplierInput(
  input: SupplierInput,
): { ok: true; fields: SupplierFields; editorName: string | null } | { ok: false; errors: FieldErrors } {
  const parsed = supplierInputSchema.safeParse(input);
  if (parsed.success) {
    const { name, address, phone, editorName } = parsed.data;
    return { ok: true, fields: { name, address, phone }, editorName };
  }

  const errors: FieldErrors = {};
  for (const issue of parsed.error.issues) {
    const field = issue.path[0];
    // Every issue this schema can raise carries one of our codes on a known field; anything else is a bug.
    if (!isField(field) || !isFieldErrorCode(issue.message)) {
      throw new Error(`Unexpected supplier validation issue: ${issue.code} at ${String(field)}`);
    }
    errors[field] ??= issue.message;
  }
  return { ok: false, errors };
}
