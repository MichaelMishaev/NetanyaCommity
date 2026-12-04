import 'server-only';
import { cookies } from 'next/headers';
import { SAVED_COOKIE } from '@/lib/saved-flash';

/** Long enough to follow the redirect; the toast expires it sooner. */
const MAX_AGE = 60;

/** For a Server Action, right before it redirects. Readable by the page, which expires it. */
export async function flashSaved(): Promise<void> {
  (await cookies()).set(SAVED_COOKIE, crypto.randomUUID(), {
    path: '/admin',
    maxAge: MAX_AGE,
    sameSite: 'lax',
    httpOnly: false,
  });
}

/** The same flag on a route handler's own response. */
export function withSavedFlash(response: Response): Response {
  response.headers.append(
    'Set-Cookie',
    `${SAVED_COOKIE}=${crypto.randomUUID()}; Path=/admin; Max-Age=${MAX_AGE}; SameSite=Lax`,
  );
  return response;
}
