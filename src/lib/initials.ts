/** ״ (U+05F4), the Hebrew gershayim that marks an abbreviation. */
const GERSHAYIM = '״';
const HEBREW_LETTER = /^[א-ת]$/u;

/**
 * The first letter of the first word and of the last word, written as a Hebrew abbreviation:
 * 'אבי בן דוד' → 'א״ד'. One word gives one letter, with no gershayim. Letters that are not Hebrew are
 * joined without one: 'Dana Levi' → 'DL'.
 */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/u).filter((word) => word.length > 0);
  const first = words[0];
  if (first === undefined) return '';
  const firstLetter = Array.from(first)[0] ?? '';
  if (words.length === 1) return firstLetter;
  const lastLetter = Array.from(words[words.length - 1] ?? '')[0] ?? '';
  const hebrew = HEBREW_LETTER.test(firstLetter) && HEBREW_LETTER.test(lastLetter);
  return firstLetter + (hebrew ? GERSHAYIM : '') + lastLetter;
}
