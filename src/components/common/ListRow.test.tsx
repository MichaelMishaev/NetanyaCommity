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

describe('List with two columns', () => {
  it('lays rows out two to a row, with hairlines as the grid gaps instead of each row’s inset hairline', () => {
    const { container } = render(
      <List columns={2}>
        <ListRow featured leading={<span />} title="ראשונה" detail="פרט" />
        <ListRow size="compact" leading={<span />} title="שנייה" />
        <ListRow size="compact" leading={<span />} title="שלישית" />
        <ListRow size="compact" span="full" leading={<span />} title="רביעית" />
      </List>,
    );
    const list = container.querySelector('ul');
    for (const token of ['grid', 'grid-cols-2', 'gap-[0.5px]', 'bg-separator', '[&>li]:bg-card', '[&>li]:before:hidden']) {
      expect(list?.classList).toContain(token);
    }
    const rows = within(container).getAllByRole('listitem');
    expect(rows.map((row) => row.classList.contains('col-span-full'))).toEqual([true, false, false, true]);
  });

  it('a featured row sits on the action colour’s soft band, with its detail in the action colour’s ink', () => {
    const { container } = render(
      <List>
        <ListRow featured leading={<span />} title="ראשונה" detail="פרט" />
      </List>,
    );
    const row = within(container).getByRole('listitem');
    expect(row.classList).toContain('from-tint-soft');
    expect(within(row).getByText('פרט').classList).toContain('text-tint-ink');
  });

  it('a one-column list keeps its rows as they were: no grid, no band, no full-row span', () => {
    const { container } = twoRows();
    expect(container.querySelector('ul')?.classList).not.toContain('grid');
    for (const row of within(container).getAllByRole('listitem')) {
      expect(row.classList).not.toContain('col-span-full');
      expect(row.classList).not.toContain('from-tint-soft');
    }
  });

  it('an external row is a plain link that opens in a new tab; an internal row is not', () => {
    const { container } = render(
      <List>
        <ListRow href="/bylaws" leading={null} title="פנימי" />
        <ListRow href="https://example.org/file.pdf" external leading={null} title="חיצוני" />
      </List>,
    );
    const [internal, outside] = Array.from(container.querySelectorAll('a'));
    expect(internal?.getAttribute('target')).toBeNull();
    expect(outside?.getAttribute('href')).toBe('https://example.org/file.pdf');
    expect(outside?.getAttribute('target')).toBe('_blank');
    expect(outside?.getAttribute('rel')).toBe('noopener noreferrer');
  });
});

describe('ListRow with content below its link', () => {
  it('puts the below content in the row, outside the link: full width on phones, lined up with the title from 768px', () => {
    const { container } = render(
      <List inset="avatar">
        <ListRow
          href="/suppliers/a1"
          leading={<span />}
          title="שם"
          below={<a href="tel:0521234567">התקשרות</a>}
        />
      </List>,
    );
    const row = within(container).getByRole('listitem');
    const [link, call] = Array.from(row.querySelectorAll('a'));
    expect(link?.getAttribute('href')).toBe('/suppliers/a1');
    expect(link?.contains(call ?? null)).toBe(false);
    expect(call?.parentElement?.classList).toContain('ps-4');
    expect(call?.parentElement?.classList).toContain('md:ps-[var(--hairline-inset,1rem)]');
  });

  it('keeps list semantics that Safari drops from an unstyled list', () => {
    const { container } = twoRows();
    expect(within(container).getByRole('list').getAttribute('role')).toBe('list');
  });
});
