import { sql } from 'drizzle-orm';
import { createDb } from '@/db/client';
import { migrateDb } from '@/db/migrate';
import { seed } from '@/db/seed/seed';
import { assertE2eDatabaseUrl, e2eDatabaseUrl } from './env';
import { e2eSeedData } from './fixtures/seed-data';

/** Drops everything in the e2e database, migrates it and seeds the synthetic data. */
export async function resetAndSeed(url: string = e2eDatabaseUrl()): Promise<void> {
  assertE2eDatabaseUrl(url);

  const { db, close } = createDb(url);
  try {
    // One statement per call: the driver does not run several in one prepared query.
    await db.execute(sql`DROP SCHEMA IF EXISTS drizzle CASCADE`);
    await db.execute(sql`DROP SCHEMA IF EXISTS public CASCADE`);
    await db.execute(sql`CREATE SCHEMA public`);
  } finally {
    await close();
  }

  await migrateDb(url);

  const { db: seeded, close: closeSeeded } = createDb(url);
  try {
    await seed(seeded, e2eSeedData);
  } finally {
    await closeSeeded();
  }
}
