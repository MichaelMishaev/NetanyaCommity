import { migrateDb } from '@/db/migrate';
import { closeTestDb, getTestDb } from './db';

export default async function globalSetup(): Promise<void> {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error('TEST_DATABASE_URL is not set');
  // Fail closed first: getTestDb refuses a URL that is not a *_test / *_e2e database or equals DATABASE_URL.
  // Only then may migrations run (they write to the database).
  getTestDb();
  await closeTestDb();
  await migrateDb(url);
}
