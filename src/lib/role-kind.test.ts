import { describe, expect, it } from 'vitest';
import { roleKind } from './role-kind';

describe('roleKind: the icon for a free-text position (D-049)', () => {
  it.each([
    ['יו״ר הנהגת הורים העירוני', 'chair'],
    ['יו"ר ועד', 'chair'],
    ['יושבת ראש הוועדה', 'chair'],
    ['מזכירת ועד עירוני', 'secretary'],
    ['גזברית', 'treasurer'],
    ['דוברת ההנהגה', 'speaker'],
    ['סגנית חינוך מיוחד', 'special'],
    ['סגנית ממלכתי דתי', 'religious'],
    ['סגנית על יסודי', 'secondary'],
    ['סגנית על־יסודי', 'secondary'],
    ['סגנית יסודי', 'primary'],
    ['אחראית גנים', 'kinder'],
  ])('%s → %s', (position, kind) => {
    expect(roleKind(position)).toBe(kind);
  });

  it('gives any other position the neutral icon, and does not read "סגנית" as kindergartens', () => {
    expect(roleKind('סגנית')).toBe('member');
    expect(roleKind('חברת הנהגה')).toBe('member');
    expect(roleKind('')).toBe('member');
  });
});
