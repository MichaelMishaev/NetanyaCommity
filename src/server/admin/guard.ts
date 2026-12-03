import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { readAdminConfig } from './config';
import { SESSION_COOKIE, verifySessionToken } from './session';

export async function isAdmin(): Promise<boolean> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const config = readAdminConfig(process.env);
  return config !== null && verifySessionToken(token, config, Date.now());
}

/** Every admin page and every admin write calls this itself: a page's check does not protect an action. */
export async function requireAdmin(): Promise<void> {
  if (!(await isAdmin())) redirect('/admin/login');
}
