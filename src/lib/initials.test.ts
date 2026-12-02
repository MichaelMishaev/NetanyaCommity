import { describe, expect, it } from 'vitest';
import { initials } from './initials';

// Synthetic data only.
describe('initials', () => {
  it.each([
    // Written as a Hebrew abbreviation: gershayim (״, U+05F4) before the last letter, as in the mock.
    ['דנה כהן', 'ד״כ'],
    ['רונית שמש', 'ר״ש'],
    ['  יעל   מור ', 'י״מ'],
    // First and last word only.
    ['אבי בן דוד', 'א״ד'],
    // One word: one letter, no gershayim.
    ['מדונה', 'מ'],
  ])('%s → %s', (name, expected) => {
    expect(initials(name)).toBe(expected);
  });

  it('uses the Hebrew gershayim, not an ASCII double quote', () => {
    expect(initials('נועה בדיקה')).toBe('נ״ב');
    expect(initials('נועה בדיקה')).not.toContain('"');
  });

  it('adds no gershayim to letters that are not Hebrew', () => {
    expect(initials('Dana Levi')).toBe('DL');
  });

  it('gives an empty string for a blank name', () => {
    expect(initials('   ')).toBe('');
  });
});
