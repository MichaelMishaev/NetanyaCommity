'use server';

import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { logInfo } from '@/lib/log';
import { clientKey } from '../rate-limit';
import { readAdminConfig } from './config';
import { attemptLogin } from './login';
import { SESSION_COOKIE } from './session';

export type LoginState = { status: 'idle' | 'wrong' | 'rate_limited' | 'unconfigured' };

/** The attributes of the session cookie (D-002), the same when it is set and when it is cleared. */
const COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: 'lax',
  path: '/',
  secure: process.env.NODE_ENV === 'production',
} as const;

/** Signs the admin in. The password is read here and never put back into the state. */
export async function signInAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  // A server action accepts whatever a caller serializes, not only the form's data.
  if (!(formData instanceof FormData)) return { status: 'wrong' };
  const password = formData.get('password');
  const result = await attemptLogin({
    password: typeof password === 'string' ? password : '',
    clientKey: clientKey(await headers()),
    nowMs: Date.now(),
    config: readAdminConfig(process.env),
  });
  // The outcome only: never the password, the address or the token.
  logInfo('admin_sign_in', { outcome: result.kind });
  if (result.kind !== 'ok') return { status: result.kind };
  (await cookies()).set(SESSION_COOKIE, result.token, { ...COOKIE_OPTIONS, expires: new Date(result.expiresAtMs) });
  redirect('/admin');
}

export async function signOutAction(): Promise<void> {
  (await cookies()).set(SESSION_COOKIE, '', { ...COOKIE_OPTIONS, maxAge: 0 });
  redirect('/admin/login');
}
