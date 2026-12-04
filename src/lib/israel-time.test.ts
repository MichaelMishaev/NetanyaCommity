import { describe, expect, it } from 'vitest';
import { israelParts, israelToUtc } from './israel-time';

const utc = (date: string, time: string) => israelToUtc(date, time)?.toISOString() ?? null;

describe('israelToUtc', () => {
  it.each([
    ['2027-01-05', '18:00', '2027-01-05T16:00:00.000Z'],
    ['2027-06-15', '18:00', '2027-06-15T15:00:00.000Z'],
    // Midnight in Israel is the day before in UTC.
    ['2027-01-01', '00:00', '2026-12-31T22:00:00.000Z'],
    ['2028-02-29', '23:59', '2028-02-29T21:59:00.000Z'],
  ])('reads %s %s as Israel time', (date, time, expected) => {
    expect(utc(date, time)).toBe(expected);
  });

  // Spring: 02:00 jumps to 03:00 on 26.03.2027 and 27.03.2026.
  it.each([
    ['2027-03-26', '02:00'],
    ['2027-03-26', '02:30'],
    ['2027-03-26', '02:59'],
    ['2026-03-27', '02:30'],
  ])('is null for the skipped wall time %s %s', (date, time) => {
    expect(israelToUtc(date, time)).toBeNull();
  });

  it('keeps the minutes on both sides of the spring change', () => {
    expect(utc('2027-03-26', '01:59')).toBe('2027-03-25T23:59:00.000Z');
    expect(utc('2027-03-26', '03:00')).toBe('2027-03-26T00:00:00.000Z');
  });

  // Autumn: 02:00 goes back to 01:00 on 25.10.2026 and 31.10.2027.
  it.each([
    ['2026-10-25', '01:00', '2026-10-24T22:00:00.000Z'],
    ['2026-10-25', '01:30', '2026-10-24T22:30:00.000Z'],
    ['2027-10-31', '01:30', '2027-10-30T22:30:00.000Z'],
    ['2026-10-25', '00:59', '2026-10-24T21:59:00.000Z'],
    ['2026-10-25', '02:00', '2026-10-25T00:00:00.000Z'],
  ])('takes the earlier instant of a repeated time: %s %s', (date, time, expected) => {
    expect(utc(date, time)).toBe(expected);
  });

  it.each([
    ['', '18:00'],
    ['2027-01-05', ''],
    ['2027-02-29', '18:00'],
    ['2027-02-30', '18:00'],
    ['2027-13-01', '18:00'],
    ['2027-00-10', '18:00'],
    ['0000-01-01', '18:00'],
    ['05.01.2027', '18:00'],
    ['2027-1-5', '18:00'],
    ['2027-01-05T00:00', '18:00'],
    ['2027-01-05', '24:00'],
    ['2027-01-05', '12:60'],
    ['2027-01-05', '1800'],
    ['2027-01-05', 'ab:cd'],
    ['2027-01-05', '18:00Z'],
  ])('is null for %j %j', (date, time) => {
    expect(israelToUtc(date, time)).toBeNull();
  });
});

describe('israelParts', () => {
  it.each([
    ['2027-01-05T16:00:00Z', '2027-01-05', '18:00'],
    ['2027-06-15T15:00:00Z', '2027-06-15', '18:00'],
    ['2026-12-31T22:00:00Z', '2027-01-01', '00:00'],
    ['2027-03-26T00:00:00Z', '2027-03-26', '03:00'],
    // Both passes of the repeated hour show the same wall time.
    ['2026-10-24T22:30:00Z', '2026-10-25', '01:30'],
    ['2026-10-24T23:30:00Z', '2026-10-25', '01:30'],
  ])('shows %s in Israel', (instant, date, time) => {
    expect(israelParts(new Date(instant))).toEqual({ date, time });
  });
});
