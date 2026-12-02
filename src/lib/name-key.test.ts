import { describe, expect, it } from 'vitest';
import { nameKey, removeInvisible } from './name-key';

describe('nameKey', () => {
  it.each([
    ['מתנ"ס דרום', 'מתנ״ס  דרום '],
    ["בית ספר ג'", 'בית ספר ג׳'],
    ['דורה-רמת ידין', 'דורה–רמת ידין'],
    ['דורה-רמת ידין', 'דורה־רמת ידין'],
    ['Abc', 'abc'],
  ])('treats %j and %j as the same key', (a, b) => {
    expect(nameKey(a)).toBe(nameKey(b));
  });

  // Typographic quotes and every Unicode dash fold to their ASCII forms, so a pasted name matches a typed one.
  describe('typographic punctuation', () => {
    it.each(['\u201C', '\u201D', '\u201E', '\u201F', '\u2033'])('treats %j as a double quote', (char) => {
      expect(nameKey(`מתנ${char}ס דרום`)).toBe(nameKey('מתנ"ס דרום'));
    });

    it.each(['\u2018', '\u2019', '\u201A', '\u201B', '\u2032'])('treats %j as an apostrophe', (char) => {
      expect(nameKey(`בית ספר ג${char}`)).toBe(nameKey("בית ספר ג'"));
    });

    it.each([
      '\u2010', '\u2011', '\u2012', '\u2013', '\u2014', '\u2015', '\u2212', '\uFE58', '\uFE63', '\uFF0D', '\u05BE',
    ])('treats %j as a hyphen', (char) => {
      expect(nameKey(`דורה${char}רמת ידין`)).toBe(nameKey('דורה-רמת ידין'));
    });
  });

  it('keeps different names apart', () => {
    expect(nameKey('היכל התרבות')).not.toBe(nameKey('היכל התרבות נתניה'));
  });

  // Rule: invisible format characters (Unicode Cf: direction marks, zero-width space/joiners, BOM) are
  // removed, not turned into spaces. The key follows what is seen, and a ZWSP renders as nothing.
  describe('invisible format characters', () => {
    const plain = 'היכל התרבות נתניה';

    it.each([
      ['a trailing RLM', 'היכל התרבות נתניה\u200F'],
      ['a leading RLM', '\u200Fהיכל התרבות נתניה'],
      ['a ZWSP before a space', 'היכל\u200B התרבות נתניה'],
      ['LRM and isolates around words', '\u2066היכל\u2069 \u200Eהתרבות נתניה'],
      ['embedding and override marks', '\u202Bהיכל התרבות\u202C \u202Eנתניה\u202C'],
      ['a BOM and an Arabic letter mark', '\uFEFFהיכל התרבות\u061C נתניה'],
      ['zero-width joiners', 'היכל\u200D התרבות\u200C נתניה'],
    ])('ignores %s', (_label, name) => {
      expect(nameKey(name)).toBe(nameKey(plain));
    });

    it('joins the letters on both sides of a ZWSP inside a word, as it renders', () => {
      expect(nameKey('אב\u200Bגד')).toBe(nameKey('אבגד'));
    });

    it('does not turn a ZWSP into a space, so it never merges with a visibly spaced name', () => {
      expect(nameKey('אב\u200Bגד')).not.toBe(nameKey('אב גד'));
    });

    it('gives an empty key for a name made only of format characters', () => {
      expect(nameKey('\u200F\u200B\uFEFF')).toBe('');
    });
  });

  // Same rule for characters that are not format characters but render as nothing or as a blank:
  // Default_Ignorable_Code_Point (Hangul fillers, combining grapheme joiner, variation selectors, Mongolian
  // vowel separator) and the Braille blank.
  describe('blank-looking and ignorable characters', () => {
    const plain = 'היכל התרבות נתניה';
    const blanks = [
      ['U+115F Hangul choseong filler', '\u115F'],
      ['U+1160 Hangul jungseong filler', '\u1160'],
      ['U+3164 Hangul filler', '\u3164'],
      ['U+FFA0 halfwidth Hangul filler', '\uFFA0'],
      ['U+2800 Braille blank', '\u2800'],
      ['U+034F combining grapheme joiner', '\u034F'],
      ['U+FE00 variation selector 1', '\uFE00'],
      ['U+FE0F variation selector 16', '\uFE0F'],
      ['U+180E Mongolian vowel separator', '\u180E'],
    ] as const;

    it.each(blanks)('ignores a trailing or leading %s', (_label, blank) => {
      expect(nameKey(`${plain}${blank}`)).toBe(nameKey(plain));
      expect(nameKey(`${blank}${plain}`)).toBe(nameKey(plain));
    });

    it('gives an empty key for a name made only of them', () => {
      expect(nameKey(blanks.map(([, blank]) => blank).join(''))).toBe('');
    });
  });
});

describe('removeInvisible', () => {
  function codePoints(from: number, to: number): string {
    return Array.from({ length: to - from + 1 }, (_, index) => String.fromCodePoint(from + index)).join('');
  }

  it('keeps every Hebrew code point (U+0590–U+05FF and U+FB1D–U+FB4F) untouched', () => {
    const hebrew = codePoints(0x0590, 0x05ff) + codePoints(0xfb1d, 0xfb4f);
    expect(removeInvisible(hebrew)).toBe(hebrew);
  });

  it('removes format, default-ignorable and Braille-blank characters', () => {
    expect(removeInvisible('א\u200Fב\u3164ג\u034Fד\uFE0Fה\u2800ו\u180Eז\u00ADח')).toBe('אבגדהוזח');
  });
});
