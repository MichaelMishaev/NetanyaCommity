// Characters that render as nothing or as a blank, so a name made of them looks empty and a name with them
// looks like one without them:
// - Cf, format characters: direction marks and isolates, zero-width space and joiners, BOM, soft hyphen;
// - Default_Ignorable_Code_Point: also the Hangul fillers (U+115F, U+1160, U+3164, U+FFA0), the combining
//   grapheme joiner U+034F, variation selectors (U+FE00–U+FE0F, U+E0100–U+E01EF), Mongolian U+180B–U+180F;
// - U+2800 Braille pattern blank.
// None of them is in the Hebrew blocks (U+0590–U+05FF, U+FB1D–U+FB4F); a test pins that.
// They are removed, not turned into spaces: what is seen decides, and a zero-width space between two
// letters joins them, as it renders.
const INVISIBLE = /[\p{Cf}\p{Default_Ignorable_Code_Point}\u2800]/gu;

export function removeInvisible(value: string): string {
  return value.replace(INVISIBLE, '');
}

// Look-alike punctuation folds to the ASCII character, so a pasted name matches a typed one:
// - double quotes: Hebrew gershayim U+05F4, curly “ ” („ ‟ and the double prime U+2033;
// - apostrophes: Hebrew geresh U+05F3, curly ‘ ’ ‚ ‛ and the prime U+2032;
// - dashes: U+2010-U+2015 (hyphen, non-breaking hyphen, figure dash, en, em, horizontal bar), the minus sign
//   U+2212, small hyphen-minus U+FE58, small and full-width hyphen-minus U+FE63 U+FF0D, Hebrew maqaf U+05BE.
const DOUBLE_QUOTES = /[\u05F4\u201C-\u201F\u2033]/g;
const APOSTROPHES = /[\u05F3\u2018-\u201B\u2032]/g;
const DASHES = /[\u2010-\u2015\u2212\uFE58\uFE63\uFF0D\u05BE]/g;

export function nameKey(name: string): string {
  return removeInvisible(name)
    .normalize('NFC')
    .replace(DOUBLE_QUOTES, '"')
    .replace(APOSTROPHES, "'")
    .replace(DASHES, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}
