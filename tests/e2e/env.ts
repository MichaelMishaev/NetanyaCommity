import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

/** E2E_DATABASE_URL from the environment, else from `.env.local` (the same lookup as playwright.config.ts). */
export function e2eDatabaseUrl(): string {
  const fromEnv = process.env.E2E_DATABASE_URL;
  if (fromEnv) return fromEnv;
  const file = existsSync('.env.local') ? parseEnv(readFileSync('.env.local', 'utf8')) : {};
  return file.E2E_DATABASE_URL ?? '';
}

/**
 * Fails closed: global setup drops the whole public schema, so only a database named *_e2e that is not
 * the app's own DATABASE_URL may be reset.
 */
export function assertE2eDatabaseUrl(url: string): void {
  if (!url) throw new Error('E2E_DATABASE_URL is not set (environment or .env.local)');
  let name: string;
  try {
    name = decodeURIComponent(new URL(url).pathname.replace(/^\//, ''));
  } catch {
    throw new Error('E2E_DATABASE_URL is not a valid URL');
  }
  if (!name.endsWith('_e2e')) {
    throw new Error(`Refusing to reset database "${name}": E2E_DATABASE_URL must name a database ending in _e2e`);
  }
  if (url === process.env.DATABASE_URL) {
    throw new Error('E2E_DATABASE_URL must not equal DATABASE_URL');
  }
}
