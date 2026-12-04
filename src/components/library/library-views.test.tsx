import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ItemFields } from './ItemFields';
import { LibraryCard } from './LibraryCard';
import { LibraryList } from './LibraryList';

vi.mock('server-only', () => ({}));

// Synthetic data only.
const item = (id: string, title: string) => ({
  id, title, description: null, yearLabel: null, updatedAt: new Date('2026-10-01T10:00:00Z'),
  file: { id: `file-${id}`, name: 'a.pdf', contentType: 'application/pdf', size: 10 },
});
const items = [item('1', 'נוהל ראשון'), item('2', 'נוהל שני')];

describe('the library without categories (D-046)', () => {
  it('the item form has a title and a description, and no category', () => {
    render(<ItemFields values={{ title: '', description: '' }} />);

    expect(screen.getAllByRole('textbox')).toHaveLength(2);
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.queryByText('קטגוריה')).toBeNull();
  });

  it('the list is one list of files, each under the page heading', () => {
    render(<LibraryList items={items} />);

    expect(screen.getAllByRole('list')).toHaveLength(1);
    expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual([
      'נוהל ראשון',
      'נוהל שני',
    ]);
    expect(screen.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual(['/files/file-1', '/files/file-2']);
  });

  it("the home's card counts the files, and is left out with none", () => {
    const { container, rerender } = render(<LibraryCard items={items} />);
    expect(screen.getByRole('link').textContent).toContain('2 קבצים להורדה');

    rerender(<LibraryCard items={[]} />);
    expect(container.textContent).toBe('');
  });
});
