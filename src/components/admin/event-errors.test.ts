import { describe, expect, it } from 'vitest';
import { eventError } from './event-errors';

describe('eventError', () => {
  it('says that a date is outside the current academic year', () => {
    expect(eventError('outside_year')).toBe('התאריך מחוץ לשנת הלימודים הנוכחית.');
  });
});
