import { fireEvent, render, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import RootError from './error';

vi.mock('next/navigation', () => ({ usePathname: () => '/' }));

class NoopObserver {
  observe() {}
  disconnect() {}
}

beforeEach(() => {
  vi.stubGlobal('IntersectionObserver', NoopObserver);
  return () => vi.unstubAllGlobals();
});

describe('error.tsx', () => {
  it('says in Hebrew that the page failed, with "טעינה מחדש", which retries, and a way home', () => {
    const retry = vi.fn();
    const { container } = render(<RootError error={new Error('synthetic')} retry={retry} />);
    const main = within(container.querySelector('main') as HTMLElement);

    expect(main.getByRole('heading', { level: 1 }).textContent).toBe('לא הצלחנו להציג את הדף');
    expect(main.getByText('בדקו את החיבור ונסו שוב.')).toBeTruthy();
    // Never the error's own message.
    expect(container.textContent).not.toContain('synthetic');

    fireEvent.click(main.getByRole('button', { name: 'טעינה מחדש' }));
    expect(retry).toHaveBeenCalledTimes(1);
    expect(main.getByRole('link', { name: 'לדף הבית' }).getAttribute('href')).toBe('/');
  });
});
