import { describe, expect, it } from 'vitest';
import { cn } from './utils';

describe('cn', () => {
  it('keeps a design font size next to a design colour', () => {
    expect(cn('text-body', 'text-label')).toBe('text-body text-label');
  });

  it('keeps every design font size with a colour', () => {
    for (const size of ['large-title', 'section', 'headline', 'body', 'subhead', 'footnote', 'caption']) {
      expect(cn(`text-${size}`, 'text-label-2')).toBe(`text-${size} text-label-2`);
    }
  });

  it('still resolves real conflicts: the later class wins', () => {
    expect(cn('text-body', 'text-subhead')).toBe('text-subhead');
    expect(cn('text-label', 'text-tint-ink')).toBe('text-tint-ink');
    expect(cn('rounded-card', 'rounded-full')).toBe('rounded-full');
    expect(cn('shadow-glass', 'shadow-primary')).toBe('shadow-primary');
    expect(cn('max-w-phone', 'max-w-tablet')).toBe('max-w-tablet');
    expect(cn('px-2', 'px-4')).toBe('px-4');
  });
});
