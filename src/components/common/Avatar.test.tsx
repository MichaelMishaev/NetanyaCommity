import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Avatar } from './Avatar';

// Synthetic data only.
describe('Avatar', () => {
  it('writes the initials as a Hebrew abbreviation and is hidden from screen readers', () => {
    const { container } = render(<Avatar name="נועה בדיקה" />);
    const avatar = container.firstElementChild;
    expect(avatar?.textContent).toBe('נ״ב');
    expect(avatar?.getAttribute('aria-hidden')).toBe('true');
  });

  it('is sized in rem, so the circle grows with the reader’s text size (200% text)', () => {
    const { container } = render(<Avatar name="נועה בדיקה" />);
    const classes = Array.from(container.firstElementChild?.classList ?? []);
    expect(classes).toContain('size-[2.5rem]');
    expect(classes).not.toContain('size-10');
  });

  it('has a 32px size for a compact tile, also in rem', () => {
    const { container } = render(<Avatar name="נועה בדיקה" size="sm" />);
    expect(container.firstElementChild?.classList).toContain('size-[2rem]');
  });
});
