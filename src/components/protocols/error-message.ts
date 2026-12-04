import { protocols } from '@/locales/he/protocols';

const errors = protocols.admin.errors;

function isCode(value: string): value is keyof typeof errors {
  return Object.hasOwn(errors, value);
}

/** The text of the upload route's `?error=` code; null with none. Anything else in the address reads as a failure. */
export function errorMessage(code: string | string[] | undefined): string | null {
  if (code === undefined) return null;
  return typeof code === 'string' && isCode(code) ? errors[code] : errors.failed;
}
