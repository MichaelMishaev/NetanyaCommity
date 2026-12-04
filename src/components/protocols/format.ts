import { protocols as t } from '@/locales/he/protocols';

/** A file's size in the unit a reader expects: bytes, whole kilobytes, or megabytes with one decimal. */
export function fileSize(bytes: number): string {
  if (bytes < 1024) return t.size.bytes(bytes);
  if (bytes < 1024 * 1024) return t.size.kilobytes(Math.round(bytes / 1024));
  return t.size.megabytes((bytes / (1024 * 1024)).toFixed(1));
}
