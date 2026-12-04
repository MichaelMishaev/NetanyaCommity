import { describe, expect, it } from 'vitest';
import { EVENT_LIMITS, type EventInput } from '../../contracts';
import { parseEventInput } from './validation';

// Synthetic data only.
const INPUT: EventInput = {
  title: 'מפגש לבדיקה',
  startsAt: '2027-01-05T18:00',
  place: 'אולם לבדיקה',
  description: 'תיאור לבדיקה',
};

const parse = (overrides: Partial<EventInput> = {}) => parseEventInput({ ...INPUT, ...overrides });
const refused = (errors: object) => ({ ok: false, errors });
const startOf = (startsAt: string) => {
  const result = parse({ startsAt });
  if (!result.ok) throw new Error(`Refused ${startsAt}: ${JSON.stringify(result.errors)}`);
  return result.fields.startsAt.toISOString();
};

describe('the limits', () => {
  it('are those of the contract', () => {
    expect(EVENT_LIMITS).toEqual({ typeName: 60, title: 120, place: 120, description: 1000, contact: 120 });
  });
});

describe('parseEventInput', () => {
  it('reads the one control as Israel time and gives exactly the four fields', () => {
    expect(parse()).toEqual({
      ok: true,
      fields: {
        title: INPUT.title,
        startsAt: new Date('2027-01-05T16:00:00Z'),
        place: INPUT.place,
        description: INPUT.description,
      },
    });
  });

  it('takes nothing else from a caller', () => {
    const extra = {
      ...INPUT,
      typeId: 'x',
      schoolId: 'x',
      contact: 'x',
      representative: 'confirmed',
      endsAt: '2027-01-05T20:00',
      status: 'cancelled',
    } as EventInput;
    expect(parseEventInput(extra)).toEqual(parse());
  });

  it.each([
    // Winter is UTC+2, summer UTC+3.
    ['2027-01-05T18:00', '2027-01-05T16:00:00.000Z'],
    ['2027-06-15T18:00', '2027-06-15T15:00:00.000Z'],
    // Midnight in Israel is the day before in UTC.
    ['2027-01-01T00:00', '2026-12-31T22:00:00.000Z'],
    ['2028-02-29T23:59', '2028-02-29T21:59:00.000Z'],
    // Both sides of the spring change.
    ['2027-03-26T01:59', '2027-03-25T23:59:00.000Z'],
    ['2027-03-26T03:00', '2027-03-26T00:00:00.000Z'],
    // The autumn change repeats 01:00-02:00: the earlier instant.
    ['2027-10-31T01:30', '2027-10-30T22:30:00.000Z'],
    ['2026-10-25T01:00', '2026-10-24T22:00:00.000Z'],
    ['2026-10-25T02:00', '2026-10-25T00:00:00.000Z'],
  ])('reads %s as %s', (startsAt, instant) => {
    expect(startOf(startsAt)).toBe(instant);
  });

  it.each(['00', '30', '59'])('ignores the seconds :%s', (seconds) => {
    expect(startOf(`2027-01-05T18:00:${seconds}`)).toBe('2027-01-05T16:00:00.000Z');
  });

  it('requires a moment', () => {
    expect(parse({ startsAt: '' })).toEqual(refused({ startsAt: 'required' }));
  });

  it.each([
    // Not real.
    '2027-02-30T18:00',
    '2027-02-29T18:00',
    '2027-13-01T18:00',
    '2027-00-10T18:00',
    '0000-01-01T18:00',
    '2027-01-05T24:00',
    '2027-01-05T12:60',
    // Skipped by the spring change.
    '2027-03-26T02:00',
    '2027-03-26T02:30',
    '2027-03-26T02:59',
    '2026-03-27T02:30',
    // Not a datetime-local value.
    '2027-01-05',
    '18:00',
    'T18:00',
    '2027-01-05T',
    '2027-01-05 18:00',
    '2027-1-5T18:00',
    '05.01.2027T18:00',
    '2027-01-05T1800',
    '2027-01-05T8:00',
    '2027-01-05T18:00Z',
    '2027-01-05T18:00+02:00',
    '2027-01-05T18:00:00Z',
    '2027-01-05T18:00:5',
    '2027-01-05T18:00:ab',
    '2027-01-05T18:00T19:00',
    '2027-01-05T18:00; DROP TABLE event',
    'tomorrow',
    'T',
  ])('refuses %j as no real moment', (startsAt) => {
    expect(parse({ startsAt })).toEqual(refused({ startsAt: 'invalid_date' }));
  });

  it('turns an empty or invisible-only description into null', () => {
    expect(parse({ description: '\u200b\n ' })).toMatchObject({ ok: true, fields: { description: null } });
  });

  // D-043.
  it.each(['', '   ', ' ', '\t\n', '\r\n', '‏', '​', ' ‏​⠀ ', '\u0000'])('requires a place, also not %j', (place) => {
    expect(parse({ place })).toEqual(refused({ place: 'required' }));
  });

  it('reports a missing place together with every other bad field', () => {
    expect(
      parse({ title: '', startsAt: '', place: ' \u200f ', description: 'א'.repeat(1001) }),
    ).toEqual(refused({ title: 'required', startsAt: 'required', place: 'required', description: 'too_long' }));
  });

  it('cleans text, and the description keeps its line breaks', () => {
    const result = parse({
      title: ' ‏מפגש​ לבדיקה\u0000 ',
      place: ' אולם‏ ',
      description: '  שורה ראשונה​\r\nשורה שנייה\u0000  ',
    });
    expect(result).toMatchObject({
      ok: true,
      fields: { title: 'מפגש לבדיקה', place: 'אולם', description: 'שורה ראשונה\nשורה שנייה' },
    });
  });

  it.each(['', '   ', ' ‏​⠀ ', '\u0000'])('requires a title, also not %j', (title) => {
    expect(parse({ title })).toEqual(refused({ title: 'required' }));
  });

  it.each(['title', 'place', 'description'] as const)('limits %s', (field) => {
    const limit = EVENT_LIMITS[field];
    expect(parse({ [field]: `  ‏${'א'.repeat(limit)}  ` })).toMatchObject({ ok: true, fields: { [field]: 'א'.repeat(limit) } });
    expect(parse({ [field]: 'א'.repeat(limit + 1) })).toEqual(refused({ [field]: 'too_long' }));
  });

  it('reports every bad field at once', () => {
    expect(
      parse({ title: '', startsAt: '2027-02-30T18:00', place: 'א'.repeat(121), description: 'א'.repeat(1001) }),
    ).toEqual(refused({ title: 'required', startsAt: 'invalid_date', place: 'too_long', description: 'too_long' }));
  });
});
