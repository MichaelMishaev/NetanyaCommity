import { describe, expect, it } from 'vitest';
import { LEADERSHIP_LIMITS } from '@/server/contracts';
import { parseEndDate, parseMemberInput } from './validation';

const VALID = { fullName: 'דנה בדיקה', positionTitle: 'גזברית לדוגמה' };
const FIELDS = ['fullName', 'positionTitle'] as const;

/** Each of these renders as nothing: direction marks, zero-width, BOM, soft hyphen, fillers, blank braille, controls. */
const INVISIBLE_ONLY = [
  '‏',
  '‎​‍',
  '﻿',
  '­',
  '⁦⁩',
  'ㅤ',
  '⠀',
  '\u0000',
  '\u0007\u001B',
  ' ‏ \t\n ',
];

describe('parseMemberInput', () => {
  it('has limits of 80 characters', () => {
    expect(LEADERSHIP_LIMITS).toEqual({ fullName: 80, positionTitle: 80 });
  });

  it('keeps a valid input, Hebrew punctuation included', () => {
    const input = { fullName: 'דנה בן־בדיקה', positionTitle: 'יו״ר לדוגמה' };
    expect(parseMemberInput(input)).toEqual({ ok: true, fields: input });
  });

  it('removes invisible and control characters, then trims', () => {
    expect(
      parseMemberInput({ fullName: '  ‏דנה\u0000 בדי​קה﻿  ', positionTitle: '\tגזברית\u0007 לדוגמה\n' }),
    ).toEqual({ ok: true, fields: { fullName: 'דנה בדיקה', positionTitle: 'גזברית לדוגמה' } });
  });

  describe.each(FIELDS)('%s', (field) => {
    it.each(['', '   ', ...INVISIBLE_ONLY])('refuses %j as empty', (value) => {
      expect(parseMemberInput({ ...VALID, [field]: value })).toEqual({ ok: false, errors: { [field]: 'required' } });
    });

    it('allows exactly 80 characters', () => {
      const value = 'א'.repeat(80);
      expect(parseMemberInput({ ...VALID, [field]: value })).toEqual({ ok: true, fields: { ...VALID, [field]: value } });
    });

    it('refuses 81 characters', () => {
      expect(parseMemberInput({ ...VALID, [field]: 'א'.repeat(81) })).toEqual({
        ok: false,
        errors: { [field]: 'too_long' },
      });
    });

    it('applies the limit after cleaning and trimming', () => {
      const value = 'א'.repeat(80);
      expect(parseMemberInput({ ...VALID, [field]: `  ‏${value}​  ` })).toEqual({
        ok: true,
        fields: { ...VALID, [field]: value },
      });
    });
  });

  it('reports both fields together', () => {
    expect(parseMemberInput({ fullName: '', positionTitle: 'א'.repeat(81) })).toEqual({
      ok: false,
      errors: { fullName: 'required', positionTitle: 'too_long' },
    });
  });
});

describe('parseEndDate', () => {
  const today = '2026-12-03';
  const from = '2026-09-01';

  it.each([
    ['today', today, from],
    ['the start date itself', from, from],
    ['a day between', '2026-10-15', from],
    ['any past date when the start is unknown', '2001-01-01', null],
    ['today when the start is unknown', today, null],
  ])('allows %s', (_name, value, effectiveFrom) => {
    expect(parseEndDate(value, today, effectiveFrom)).toEqual({ ok: true, date: value });
  });

  it('refuses an empty value as required', () => {
    expect(parseEndDate('', today, from)).toEqual({ ok: false, code: 'required' });
  });

  it.each(['2026-12-04', '2027-01-01', '2099-12-31'])('refuses the future date %s', (value) => {
    expect(parseEndDate(value, today, from)).toEqual({ ok: false, code: 'future_date' });
    expect(parseEndDate(value, today, null)).toEqual({ ok: false, code: 'future_date' });
  });

  it.each(['2026-08-31', '2020-01-01'])('refuses %s, before the start date', (value) => {
    expect(parseEndDate(value, today, from)).toEqual({ ok: false, code: 'before_start' });
  });

  it.each([
    '2026-02-30',
    '2026-02-29',
    '2026-04-31',
    '2026-13-01',
    '2026-00-10',
    '2026-10-00',
    '2026-9-1',
    '01/10/2026',
    '01.10.2026',
    '20261001',
    '2026-10-01T00:00:00Z',
    '2026-10-01x',
    'infinity',
    'today',
    'אתמול',
  ])('refuses %j, which is not a real ISO date', (value) => {
    expect(parseEndDate(value, today, null)).toEqual({ ok: false, code: 'invalid_date' });
  });

  it('allows a real leap day', () => {
    expect(parseEndDate('2024-02-29', today, null)).toEqual({ ok: true, date: '2024-02-29' });
  });
});
