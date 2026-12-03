import { describe, expect, it } from 'vitest';
import { todayInIsrael } from './datetime';

describe('todayInIsrael', () => {
  it.each([
    ['midday', '2026-12-03T10:00:00Z', '2026-12-03'],
    ['one minute before midnight in winter (UTC+2)', '2026-12-03T21:59:00Z', '2026-12-03'],
    ['midnight in winter', '2026-12-03T22:00:00Z', '2026-12-04'],
    ['one minute before midnight in summer (UTC+3)', '2026-07-01T20:59:00Z', '2026-07-01'],
    ['midnight in summer', '2026-07-01T21:00:00Z', '2026-07-02'],
    ['the new year, before UTC reaches it', '2026-12-31T22:30:00Z', '2027-01-01'],
    ['a leap day', '2028-02-28T22:00:00Z', '2028-02-29'],
  ])('gives the Israeli date at %s', (_name, instant, expected) => {
    expect(todayInIsrael(new Date(instant))).toBe(expected);
  });
});
