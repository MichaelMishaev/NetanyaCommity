import { describe, expect, it } from 'vitest';
import { SCHOOL_LIMITS } from '../../contracts';
import { parseSchoolName } from './validation';

// Synthetic data only.
describe('parseSchoolName', () => {
  it('has the limit of the contract', () => {
    expect(SCHOOL_LIMITS).toEqual({ name: 80 });
  });

  it('removes invisible and control characters, then trims', () => {
    expect(parseSchoolName('  ‏בית ספר​ לדוגמה\u0000 ⠀')).toEqual({ ok: true, name: 'בית ספר לדוגמה' });
  });

  it('keeps Hebrew punctuation as typed: only the duplicate key folds it', () => {
    expect(parseSchoolName('ממ״ד בדיקה')).toEqual({ ok: true, name: 'ממ״ד בדיקה' });
  });

  it.each(['', '   ', '‏​', '⠀', '\u0000', '\t\n'])('requires a name: %j', (value) => {
    expect(parseSchoolName(value)).toEqual({ ok: false, errors: { name: 'required' } });
  });

  it('accepts 80 characters and refuses 81', () => {
    expect(parseSchoolName('א'.repeat(80))).toEqual({ ok: true, name: 'א'.repeat(80) });
    expect(parseSchoolName('א'.repeat(81))).toEqual({ ok: false, errors: { name: 'too_long' } });
  });

  it('applies the limit after cleaning and trimming', () => {
    expect(parseSchoolName(`  ‏${'א'.repeat(80)}​  `)).toEqual({ ok: true, name: 'א'.repeat(80) });
  });
});
