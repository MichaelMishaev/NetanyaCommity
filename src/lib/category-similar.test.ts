import { describe, expect, it } from 'vitest';
import { orderBySimilarity } from './category-similar';

const types = [{ name: 'הגברה' }, { name: 'אוכל וקייטרינג' }, { name: 'ספר מחזור' }];

describe('orderBySimilarity', () => {
  it('lists similar types first and keeps the given order otherwise', () => {
    expect(orderBySimilarity('קייטרינג בשרי', types).map((t) => [t.name, t.similar])).toEqual([
      ['אוכל וקייטרינג', true],
      ['הגברה', false],
      ['ספר מחזור', false],
    ]);
  });
  it('ignores a leading ה or ו and words under three letters', () => {
    expect(orderBySimilarity('גברה', types)[0]).toMatchObject({ name: 'הגברה', similar: true });
    expect(orderBySimilarity('של', types).some((t) => t.similar)).toBe(false);
  });
});
