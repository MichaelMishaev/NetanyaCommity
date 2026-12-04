import { readFile } from 'node:fs/promises';
import { createDb } from '../client';
import { assertLocalDatabase, importVendors, type VendorFile } from './vendors';

// `pnpm db:import-vendors`: the committee's vendors from the git-ignored .data/vendors-import.json, local only.
const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL is not set');
  process.exit(1);
}
assertLocalDatabase(url);

const file = JSON.parse(await readFile('.data/vendors-import.json', 'utf8')) as VendorFile;
const { db, close } = createDb(url);
try {
  console.log('Vendor import:', await importVendors(db, process.env.MUNICIPALITY_SLUG ?? 'netanya', file));
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await close();
}
