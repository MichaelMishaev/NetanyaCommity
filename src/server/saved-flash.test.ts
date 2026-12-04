import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SAVED_COOKIE } from '@/lib/saved-flash';
import { flashSaved, withSavedFlash } from './saved-flash';

const { cookies, set } = vi.hoisted(() => {
  const set = vi.fn();
  return { set, cookies: vi.fn(async () => ({ get: () => undefined, set })) };
});

vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({ cookies }));

/** The `admin_saved` cookie of a response, as its value and its attributes in lower case. */
function flashOf(response: Response): { value: string; attributes: string[] } {
  const headers = response.headers.getSetCookie().filter((header) => header.startsWith(`${SAVED_COOKIE}=`));
  expect(headers).toHaveLength(1);
  const [pair = '', ...attributes] = (headers[0] ?? '').split(';').map((part) => part.trim());
  return { value: pair.slice(SAVED_COOKIE.length + 1), attributes: attributes.map((part) => part.toLowerCase()) };
}

const redirectTo = (location: string) => new Response(null, { status: 303, headers: { Location: location } });

beforeEach(() => {
  // A stopped clock: a value made of the time alone would repeat.
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2098-01-01T10:00:00Z'));
  set.mockClear();
  cookies.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
});

it('names the cookie admin_saved', () => {
  expect(SAVED_COOKIE).toBe('admin_saved');
});

describe('flashSaved', () => {
  it('sets a short-lived cookie that the admin pages can read and expire', async () => {
    await flashSaved();

    expect(set).toHaveBeenCalledTimes(1);
    expect(set).toHaveBeenCalledWith(SAVED_COOKIE, expect.any(String), {
      path: '/admin',
      maxAge: 60,
      sameSite: 'lax',
      httpOnly: false,
    });
    expect(set.mock.calls[0]?.[1]).not.toBe('');
  });

  it('gives a different value on every call', async () => {
    for (let i = 0; i < 5; i += 1) await flashSaved();

    expect(new Set(set.mock.calls.map((call) => call[1] as string)).size).toBe(5);
  });
});

describe('withSavedFlash', () => {
  it('adds the cookie to the response and keeps its status and address, without cookies()', () => {
    const response = withSavedFlash(redirectTo('/admin/library'));

    expect(response.status).toBe(303);
    expect(response.headers.get('Location')).toBe('/admin/library');
    const { value, attributes } = flashOf(response);
    expect(value).not.toBe('');
    expect(attributes).toEqual(expect.arrayContaining(['path=/admin', 'max-age=60', 'samesite=lax']));
    expect(attributes).not.toContain('httponly');
    expect(cookies).not.toHaveBeenCalled();
  });

  it('gives a different value on every call', () => {
    const values = Array.from({ length: 5 }, () => flashOf(withSavedFlash(redirectTo('/admin'))).value);

    expect(new Set(values).size).toBe(5);
  });
});
