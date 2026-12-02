import { describe, expect, it } from 'vitest';
import { SUPPLIER_LIMITS, type SupplierInput } from '../contracts';
import { parseSupplierInput } from './validation';

function input(overrides: Partial<SupplierInput> = {}): SupplierInput {
  return { name: 'ספק בדיקה', address: 'רחוב הבדיקה 1', phone: '09-8308811', editorName: 'עורכת בדיקה', ...overrides };
}

describe('parseSupplierInput', () => {
  it('trims every field', () => {
    expect(
      parseSupplierInput({ name: '  ספק  ', address: '\tרחוב 1 \n', phone: ' 09-8308811 ', editorName: '  דנה ' }),
    ).toEqual({
      ok: true,
      fields: { name: 'ספק', address: 'רחוב 1', phone: '09-8308811' },
      editorName: 'דנה',
    });
  });

  it('turns empty and blank optional fields into null', () => {
    expect(parseSupplierInput(input({ address: '', phone: '   ', editorName: ' ' }))).toEqual({
      ok: true,
      fields: { name: 'ספק בדיקה', address: null, phone: null },
      editorName: null,
    });
  });

  it.each(['', '   '])('requires a name (%j)', (name) => {
    expect(parseSupplierInput(input({ name }))).toEqual({ ok: false, errors: { name: 'required' } });
  });

  it.each([
    ['name', SUPPLIER_LIMITS.name],
    ['address', SUPPLIER_LIMITS.address],
    ['editorName', SUPPLIER_LIMITS.editorName],
  ] as const)('accepts %s at its limit and rejects one character more', (field, limit) => {
    expect(parseSupplierInput(input({ [field]: 'א'.repeat(limit) })).ok).toBe(true);
    expect(parseSupplierInput(input({ [field]: 'א'.repeat(limit + 1) }))).toEqual({
      ok: false,
      errors: { [field]: 'too_long' },
    });
  });

  it('rejects a phone over its limit as too_long, not invalid_phone', () => {
    const phone = '0'.repeat(SUPPLIER_LIMITS.phone + 1);
    expect(parseSupplierInput(input({ phone }))).toEqual({ ok: false, errors: { phone: 'too_long' } });
  });

  it('checks the limit after trimming', () => {
    const name = `  ${'א'.repeat(SUPPLIER_LIMITS.name)}  `;
    expect(parseSupplierInput(input({ name }))).toMatchObject({ ok: true, fields: { name: 'א'.repeat(SUPPLIER_LIMITS.name) } });
    const phone = `${' '.repeat(10)}09-8308811${' '.repeat(SUPPLIER_LIMITS.phone)}`;
    expect(parseSupplierInput(input({ phone }))).toMatchObject({ ok: true, fields: { phone: '09-8308811' } });
  });

  it.each([
    ['098308811', '09-8308811'],
    ['+972 53 320 2289', '053-3202289'],
    ['1700123456', '1-700-123-456'],
    [' *6050 ', '*6050'],
  ])('canonicalizes the phone %j to %j', (phone, canonical) => {
    expect(parseSupplierInput(input({ phone }))).toMatchObject({ ok: true, fields: { phone: canonical } });
  });

  it.each(['533202289', '09-830881', 'abc', '*605'])('rejects the phone %j as invalid_phone', (phone) => {
    expect(parseSupplierInput(input({ phone }))).toEqual({ ok: false, errors: { phone: 'invalid_phone' } });
  });

  describe('invisible characters (removed before trimming and before every check)', () => {
    it.each(['\u200F', '\u200B', '\uFEFF', ' \u200E\u2066 \u2069 '])('treats a name made only of %j as empty', (name) => {
      expect(parseSupplierInput(input({ name }))).toEqual({ ok: false, errors: { name: 'required' } });
    });

    it.each([
      ['U+3164 Hangul filler', '\u3164'],
      ['U+115F and U+1160 Hangul fillers', '\u115F\u1160'],
      ['U+FFA0 halfwidth Hangul filler', '\uFFA0'],
      ['U+2800 Braille blank', '\u2800'],
      ['U+034F combining grapheme joiner', '\u034F'],
      ['variation selectors', '\uFE00\uFE0F'],
      ['U+180E Mongolian vowel separator', '\u180E'],
    ])('treats a name made only of %s as empty', (_label, name) => {
      expect(parseSupplierInput(input({ name }))).toEqual({ ok: false, errors: { name: 'required' } });
    });

    it('removes blank-looking characters from the stored name', () => {
      expect(parseSupplierInput(input({ name: 'היכל התרבות נתניה\u034F\u3164\u2800' }))).toMatchObject({
        ok: true,
        fields: { name: 'היכל התרבות נתניה' },
      });
    });

    it('removes format characters from every stored field', () => {
      expect(
        parseSupplierInput({
          name: '\u200Fהיכל התרבות נתניה\u200F',
          address: 'רזיאל\u200B 4\u202C',
          phone: '\u200E09-8308811\u200E',
          editorName: '\uFEFFדנה\u061C',
        }),
      ).toEqual({
        ok: true,
        fields: { name: 'היכל התרבות נתניה', address: 'רזיאל 4', phone: '09-8308811' },
        editorName: 'דנה',
      });
    });

    it('removes control characters such as NUL, keeping tab and newline for trimming', () => {
      expect(
        parseSupplierInput({
          name: 'ספק\u0000 בדיקה\u0007',
          address: '\u001Fרחוב\u007F 1\u0085',
          phone: '09-8308811\u0000',
          editorName: '\tדנה\u000B\n',
        }),
      ).toEqual({
        ok: true,
        fields: { name: 'ספק בדיקה', address: 'רחוב 1', phone: '09-8308811' },
        editorName: 'דנה',
      });
    });

    it('turns an optional field of only invisible characters into null', () => {
      expect(parseSupplierInput(input({ address: '\u200F\u0000', editorName: '\u200B' }))).toMatchObject({
        ok: true,
        fields: { address: null },
        editorName: null,
      });
    });

    it('applies the length limit to the visible characters only', () => {
      const name = `${'א'.repeat(SUPPLIER_LIMITS.name)}${'\u200F'.repeat(5)}`;
      expect(parseSupplierInput(input({ name }))).toMatchObject({ ok: true, fields: { name: 'א'.repeat(SUPPLIER_LIMITS.name) } });
    });
  });

  it('reports every invalid field at once', () => {
    expect(
      parseSupplierInput({
        name: '',
        address: 'א'.repeat(SUPPLIER_LIMITS.address + 1),
        phone: '533202289',
        editorName: 'א'.repeat(SUPPLIER_LIMITS.editorName + 1),
      }),
    ).toEqual({
      ok: false,
      errors: { name: 'required', address: 'too_long', phone: 'invalid_phone', editorName: 'too_long' },
    });
  });
});
