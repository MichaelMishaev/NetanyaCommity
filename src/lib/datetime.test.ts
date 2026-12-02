import { describe, expect, it } from 'vitest';
import { formatDateTimeIL } from './datetime';

describe('formatDateTimeIL', () => {
  it('formats winter time (UTC+2) as DD.MM.YYYY, HH:mm', () => {
    expect(formatDateTimeIL(new Date('2026-12-02T10:30:00Z'))).toBe('02.12.2026, 12:30');
  });

  it('formats summer time (UTC+3)', () => {
    expect(formatDateTimeIL(new Date('2026-07-01T10:30:00Z'))).toBe('01.07.2026, 13:30');
  });

  it('uses the Israeli date near midnight, with a 24-hour clock', () => {
    expect(formatDateTimeIL(new Date('2026-12-31T22:05:00Z'))).toBe('01.01.2027, 00:05');
  });
});
