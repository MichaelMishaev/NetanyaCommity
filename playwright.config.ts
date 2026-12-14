import { defineConfig, devices } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

const env = existsSync('.env.local') ? parseEnv(readFileSync('.env.local', 'utf8')) : {};
const e2eDatabaseUrl = process.env.E2E_DATABASE_URL ?? env.E2E_DATABASE_URL ?? '';

export default defineConfig({
  testDir: 'tests/e2e',
  globalSetup: './tests/e2e/global-setup.ts',
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:3100',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'corepack pnpm build && PORT=3100 corepack pnpm start',
    url: 'http://localhost:3100',
    // Never reuse: a server already on 3100 may point at another database (e.g. the dev one).
    reuseExistingServer: false,
    timeout: 300_000,
    env: {
      DATABASE_URL: e2eDatabaseUrl,
      MUNICIPALITY_SLUG: process.env.MUNICIPALITY_SLUG ?? env.MUNICIPALITY_SLUG ?? 'netanya',
      RATE_LIMIT_MAX_WRITES: '1000',
      // Uploads of the browser tests, apart from any real ones. Git ignores .data/.
      FILE_STORAGE_DIR: '.data/e2e-uploads',
      // The app prefers R2 when configured. Keep browser-test uploads on disk even with R2 in .env.local.
      R2_ACCOUNT_ID: '',
      R2_ACCESS_KEY_ID: '',
      R2_SECRET_ACCESS_KEY: '',
      R2_BUCKET: '',
      // Test-only: the hash of tests/e2e/admin.spec.ts's synthetic password, and a secret used nowhere else.
      ADMIN_PASSWORD_HASH: 'scrypt:tETC3giIK8ED_BBYQw9LHQ:OKUfobuasJ7XXa-lb5uKr0M4ruX4ZlpxS_wbnzOZskU3Z2yWXHNWBQDdll1nfx5hUE8LIc7uu4KiAVFqnXixlQ',
      ADMIN_SESSION_SECRET: 'e2e-only-session-secret-used-nowhere-else',
    },
  },
  projects: [
    {
      name: 'chromium-320',
      use: { ...devices['Desktop Chrome'], viewport: { width: 320, height: 640 } },
    },
    {
      name: 'chromium-375',
      use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 } },
    },
    {
      name: 'webkit-375',
      use: { ...devices['iPhone 13'], viewport: { width: 375, height: 812 } },
    },
  ],
});
