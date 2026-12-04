const FINALS: Record<string, string> = { ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ' };

/** What search compares: final letters folded; quotes, geresh, gershayim, hyphens, maqaf and punctuation removed. */
export function searchKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/[ךםןףץ]/g, (letter) => FINALS[letter] ?? letter)
    .replace(/["'׳״‘-‟.,\-‐-―־]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Every word of the query appears in the vendor's name, note, address or type names. */
export function matchesVendor(
  vendor: { name: string; note: string | null; address: string | null },
  typeNames: string[],
  query: string,
): boolean {
  const words = searchKey(query);
  if (words === '') return true;
  const text = searchKey([vendor.name, vendor.note ?? '', vendor.address ?? '', ...typeNames].join(' '));
  return words.split(' ').every((word) => text.includes(word));
}
