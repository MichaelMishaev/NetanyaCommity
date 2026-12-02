import { resetAndSeed } from './setup-db';

/** Runs once before the browsers: resets `netanya_e2e` (guarded to *_e2e) and seeds synthetic data. */
export default async function globalSetup(): Promise<void> {
  await resetAndSeed();
}
