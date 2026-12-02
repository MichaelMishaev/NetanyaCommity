import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

export type Db = PostgresJsDatabase<typeof schema>;

export function createDb(url: string): { db: Db; close(): Promise<void> } {
  // NOTICEs (e.g. "already exists, skipping" from the migrator) are informational; don't print them.
  // connect_timeout (seconds): an unreachable database fails the request instead of hanging it.
  const client = postgres(url, { onnotice: () => {}, connect_timeout: 10 });
  const db = drizzle(client, { schema });
  return { db, close: () => client.end() };
}

// Cached on globalThis: `next dev` re-evaluates modules on hot reload, and a module-level variable would
// open a new connection pool each time.
const cache = globalThis as typeof globalThis & { __netanyaDb?: Db };

/** Process-wide database, created on first use from DATABASE_URL. */
export function getDb(): Db {
  if (cache.__netanyaDb) return cache.__netanyaDb;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set');
  cache.__netanyaDb = createDb(url).db;
  return cache.__netanyaDb;
}
