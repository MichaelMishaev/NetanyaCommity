import { render, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { List, ListRow } from './ListRow';

// Synthetic data only.
function twoRows() {
  return render(
    <List>
      <ListRow leading={<span />} title="שורה ראשונה" detail="פרט" />
      <ListRow leading={<span />} title="שורה שנייה" />
    </List>,
  );
}

describe('ListRow hairline', () => {
  // Regression: a missing space once fused two classes ("…top-0not-first:before:end-0"), so the
  // hairline had no inline end, shrank to zero width and no list showed row dividers.
  it('places the hairline with separate, well-formed classes: top, inline start and end, height, colour', () => {
    const { container } = twoRows();
    const rows = within(container).getAllByRole('listitem');
    expect(rows).toHaveLength(2);

    const tokens = Array.from(rows[1]?.classList ?? []);
    for (const token of [
      'not-first:before:absolute',
      'not-first:before:top-0',
      'not-first:before:end-0',
      'not-first:before:start-(--hairline-inset)',
      'not-first:before:h-[0.5px]',
      'not-first:before:bg-separator',
    ]) {
      expect(tokens).toContain(token);
    }
  });

  it('has no class token with two variant chains fused together', () => {
    const { container } = twoRows();
    for (const row of within(container).getAllByRole('listitem')) {
      for (const token of Array.from(row.classList)) {
        expect(token, `fused class "${token}"`).not.toMatch(/[\w\]\)]not-first:/);
        expect(token.split('not-first:').length, `fused class "${token}"`).toBeLessThanOrEqual(2);
      }
    }
  });
});
