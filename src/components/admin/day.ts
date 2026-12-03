/** `02.12.2026` from `2026-12-02`. */
export function day(iso: string): string {
  return iso.split('-').reverse().join('.');
}
