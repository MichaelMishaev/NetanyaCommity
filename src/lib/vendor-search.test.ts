import { describe, expect, it } from 'vitest';
import { matchesVendor, searchKey } from './vendor-search';

const vendor = { name: 'ספק בדיקה', note: 'צלם מגנטים', address: 'רחוב הניסיון 1' };

describe('searchKey', () => {
  it('folds Hebrew final letters, quotes, hyphens and spacing', () => {
    expect(searchKey('צלמים')).toContain(searchKey('צלם'));
    expect(searchKey('ספקי תל״ן')).toContain(searchKey('תלן'));
    expect(searchKey('ספקי תל"ן')).toBe(searchKey('ספקי  תל״ן '));
    expect(searchKey('דורה-רמת')).toBe(searchKey('דורהרמת'));
  });
});

describe('matchesVendor', () => {
  it('matches everything on a blank query', () => {
    expect(matchesVendor(vendor, [], '  ')).toBe(true);
  });
  it('needs every word, across name, note, address and type names', () => {
    expect(matchesVendor(vendor, ['הגברה'], 'הגברה ניסיון')).toBe(true);
    expect(matchesVendor(vendor, ['הגברה'], 'הגברה תאורה')).toBe(false);
  });
  it('copes with missing note and address', () => {
    expect(matchesVendor({ name: 'ספק', note: null, address: null }, [], 'ספק')).toBe(true);
  });
});
