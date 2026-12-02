import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { createDb } from './client';

/** The migrations Drizzle generated, in `drizzle/` at the project root. */
export const DEFAULT_MIGRATIONS_FOLDER = resolve(process.cwd(), 'drizzle');

/**
 * Applies every migration in `folder`. Fails loudly when the folder or its `meta/_journal.json` is missing,
 * so a wrong working directory or a deleted folder can never look like a successful, empty migration.
 */
export async function migrateDb(url: string, folder: string = DEFAULT_MIGRATIONS_FOLDER): Promise<void> {
  const journal = resolve(folder, 'meta', '_journal.json');
  if (!existsSync(journal)) {
    throw new Error(`Migrations not found: ${journal} does not exist (run "pnpm db:generate", or check the folder).`);
  }
  const { db, close } = createDb(url);
  try {
    await migrate(db, { migrationsFolder: folder });
  } finally {
    await close();
  }
}
