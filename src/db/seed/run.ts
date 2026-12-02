import { createDb } from '../client';
import { realData } from './data';
import { seed } from './seed';

// `pnpm db:seed`: seeds DATABASE_URL with the real data and prints what was inserted.
// Uses its own connection (not getDb's process-wide pool) so it can close it and let the process exit.
const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL is not set');
  process.exit(1);
}

const { db, close } = createDb(url);
try {
  const report = await seed(db, realData);
  console.log('Seed inserted:', report);
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await close();
}
