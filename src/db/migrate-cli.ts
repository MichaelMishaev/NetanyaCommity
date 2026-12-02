import { resolve } from 'node:path';
import { DEFAULT_MIGRATIONS_FOLDER, migrateDb } from './migrate';

// Entry point of `pnpm db:migrate`. An optional first argument names another migrations folder.
const url = process.env.DATABASE_URL;
if (!url) {
  process.stderr.write('DATABASE_URL is not set\n');
  process.exit(1);
}
const folder = process.argv[2] === undefined ? DEFAULT_MIGRATIONS_FOLDER : resolve(process.argv[2]);

migrateDb(url, folder).then(
  () => process.stdout.write('Migrations applied\n'),
  (error: unknown) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exit(1);
  },
);
