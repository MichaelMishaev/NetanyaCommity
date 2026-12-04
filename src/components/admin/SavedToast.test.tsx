import { act, render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AdminLayout from '@/app/admin/layout';
import { SavedToast } from './SavedToast';

const { jar } = vi.hoisted(() => ({ jar: { flash: undefined as string | undefined } }));

vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (name === 'admin_saved' && jar.flash !== undefined ? { name, value: jar.flash } : undefined),
    set: () => {},
  }),
}));

const SAVED = 'השינוי נשמר';

/** The component remembers what it showed for as long as the module lives, so no two tests share a value. */
let saves = 0;
const fresh = () => `flash-${(saves += 1)}`;

const shown = () => screen.getByRole('status').textContent;
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
/** As the server leaves it after a save. */
const leaveCookie = (value: string) => {
  document.cookie = `admin_saved=${value}; path=/admin`;
};

beforeEach(() => {
  vi.useFakeTimers();
  // A cookie of path /admin is only visible from under it.
  window.history.replaceState(null, '', '/admin/schools');
  jar.flash = undefined;
});

afterEach(() => {
  document.cookie = 'admin_saved=; path=/admin; max-age=0';
  vi.useRealTimers();
});

describe('SavedToast', () => {
  it('has an empty live region when nothing was saved', () => {
    render(<SavedToast flash={undefined} />);

    expect(shown()).toBe('');
  });

  it('announces the save and expires the cookie', () => {
    const save = fresh();
    leaveCookie(save);
    expect(document.cookie).toContain(`admin_saved=${save}`);

    render(<SavedToast flash={save} />);

    expect(shown()).toBe(SAVED);
    expect(document.cookie).not.toContain('admin_saved');
  });

  it('removes the text after 3500 ms and keeps the live region', () => {
    const save = fresh();
    render(<SavedToast flash={save} />);

    wait(3499);
    expect(shown()).toBe(SAVED);
    wait(1);
    expect(shown()).toBe('');
  });

  it('announces in a region that was there before the save', () => {
    const save = fresh();
    const { rerender } = render(<SavedToast flash={undefined} />);
    const region = screen.getByRole('status');

    rerender(<SavedToast flash={save} />);

    expect(screen.getByRole('status')).toBe(region);
    expect(region.textContent).toBe(SAVED);
  });

  it.each([
    ['the same value', true],
    ['no value, the cookie being gone', false],
  ])('is not cut short or prolonged by a re-render with %s', (_case, same) => {
    const save = fresh();
    const { rerender } = render(<SavedToast flash={save} />);
    wait(2000);

    rerender(<SavedToast flash={same ? save : undefined} />);

    expect(shown()).toBe(SAVED);
    wait(1499);
    expect(shown()).toBe(SAVED);
    wait(1);
    expect(shown()).toBe('');
  });

  it('does not show a value again once it is gone', () => {
    const save = fresh();
    const { rerender } = render(<SavedToast flash={save} />);
    wait(3500);

    rerender(<SavedToast flash={save} />);
    expect(shown()).toBe('');
    rerender(<SavedToast flash={undefined} />);
    expect(shown()).toBe('');
    rerender(<SavedToast flash={save} />);
    expect(shown()).toBe('');
  });

  it('shows the next save after the last one is gone, and expires its cookie', () => {
    const first = fresh();
    const second = fresh();
    const { rerender } = render(<SavedToast flash={first} />);
    wait(3500);
    rerender(<SavedToast flash={undefined} />);
    leaveCookie(second);

    rerender(<SavedToast flash={second} />);

    expect(shown()).toBe(SAVED);
    expect(document.cookie).not.toContain('admin_saved');
    wait(3500);
    expect(shown()).toBe('');
  });

  it('starts the time again for a save made while it is shown', () => {
    const first = fresh();
    const second = fresh();
    const { rerender } = render(<SavedToast flash={first} />);
    wait(2000);

    rerender(<SavedToast flash={second} />);

    wait(3499);
    expect(shown()).toBe(SAVED);
    wait(1);
    expect(shown()).toBe('');
  });

  it('still shows and then removes the text in strict mode, where effects run twice', () => {
    const save = fresh();
    render(
      <StrictMode>
        <SavedToast flash={save} />
      </StrictMode>,
    );

    expect(shown()).toBe(SAVED);
    wait(3500);
    expect(shown()).toBe('');
  });

  // Regressions: after the admin leaves /admin, Back and Forward restore the layout's old data, flash included.
  it.each([
    ['after its toast ended', 3500],
    ['while its toast was still up', 1000],
  ])('does not show a value to a new instance, the last one unmounted %s', (_case, after) => {
    const save = fresh();
    const first = render(<SavedToast flash={save} />);
    expect(shown()).toBe(SAVED);
    wait(after);
    first.unmount();

    const { rerender } = render(<SavedToast flash={save} />);

    expect(shown()).toBe('');
    rerender(<SavedToast flash={fresh()} />);
    expect(shown()).toBe(SAVED);
  });

  it('does not show an earlier instance’s value that arrives by a re-render', () => {
    const save = fresh();
    render(<SavedToast flash={save} />).unmount();
    const { rerender } = render(<SavedToast flash={undefined} />);

    rerender(<SavedToast flash={save} />);

    expect(shown()).toBe('');
    rerender(<SavedToast flash={fresh()} />);
    expect(shown()).toBe(SAVED);
  });

  it('does not show an older value again after a newer one', () => {
    const older = fresh();
    const newer = fresh();
    const { rerender } = render(<SavedToast flash={older} />);
    wait(3500);
    rerender(<SavedToast flash={newer} />);
    wait(3500);

    rerender(<SavedToast flash={older} />);

    expect(shown()).toBe('');
    rerender(<SavedToast flash={fresh()} />);
    expect(shown()).toBe(SAVED);
  });

  it('is not prolonged or cut short when an older value comes back while a newer one is shown', () => {
    const older = fresh();
    const newer = fresh();
    const { rerender } = render(<SavedToast flash={older} />);
    wait(1000);
    rerender(<SavedToast flash={newer} />);
    wait(2000);

    rerender(<SavedToast flash={older} />);

    expect(shown()).toBe(SAVED);
    wait(1499);
    expect(shown()).toBe(SAVED);
    wait(1);
    expect(shown()).toBe('');
  });
});

describe('the admin layout', () => {
  const page = async () => render(await AdminLayout({ children: <p>תוכן העמוד</p> }));

  it('shows the page and announces a save that the cookie carries', async () => {
    jar.flash = fresh();

    await page();

    expect(screen.getByText('תוכן העמוד')).toBeTruthy();
    expect(shown()).toBe(SAVED);
  });

  it('shows the page with an empty live region when there is no cookie', async () => {
    await page();

    expect(screen.getByText('תוכן העמוד')).toBeTruthy();
    expect(shown()).toBe('');
  });
});
