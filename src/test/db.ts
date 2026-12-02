import { sql } from 'drizzle-orm';
import { createDb, type Db } from '@/db/client';

/** Fail closed: resetDb truncates every table, so only databases named *_test or *_e2e are allowed. */
function assertTestDatabaseUrl(url: string): void {
  if (url === process.env.DATABASE_URL) {
    throw new Error('TEST_DATABASE_URL must not equal DATABASE_URL');
  }
  let name: string;
  try {
    name = decodeURIComponent(new URL(url).pathname.replace(/^\//, ''));
  } catch {
    throw new Error('TEST_DATABASE_URL is not a valid URL');
  }
  if (!name.endsWith('_test') && !name.endsWith('_e2e')) {
    throw new Error('TEST_DATABASE_URL must name a database ending in _test or _e2e');
  }
}

let current: { db: Db; close(): Promise<void> } | undefined;

/** Database for integration tests, from TEST_DATABASE_URL. */
export function getTestDb(): Db {
  if (current) return current.db;
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error('TEST_DATABASE_URL is not set');
  assertTestDatabaseUrl(url);
  current = createDb(url);
  return current.db;
}

/**
 * Empties every table in the public schema and restarts identities.
 * Drizzle's migrations table lives in the drizzle schema, so it is untouched.
 */
export async function resetDb(db: Db): Promise<void> {
  await db.execute(sql`
    DO $$
    DECLARE tables text;
    BEGIN
      SELECT string_agg(format('%I.%I', schemaname, tablename), ', ')
        INTO tables
        FROM pg_tables
        WHERE schemaname = 'public';
      IF tables IS NOT NULL THEN
        EXECUTE 'TRUNCATE TABLE ' || tables || ' RESTART IDENTITY CASCADE';
      END IF;
    END $$;
  `);
}

export async function closeTestDb(): Promise<void> {
  const open = current;
  current = undefined;
  if (open) await open.close();
}
