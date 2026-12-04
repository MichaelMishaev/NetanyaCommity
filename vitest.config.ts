import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import tsconfigPaths from 'vite-tsconfig-paths';
import { defineConfig } from 'vitest/config';

const envFile = '.env.local';
const localEnv: Record<string, string> = existsSync(envFile)
  ? Object.fromEntries(Object.entries(parseEnv(readFileSync(envFile, 'utf8'))).flatMap(([k, v]) => (v === undefined ? [] : [[k, v]])))
  : {};

// globalSetup runs in the main process, which does not get `test.env`.
for (const [key, value] of Object.entries(localEnv)) process.env[key] ??= value;

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          include: ['src/**/*.test.ts'],
          exclude: ['src/**/*.int.test.ts', 'node_modules/**'],
          environment: 'node',
          // Password tests run real scrypt, which passes the 5s default on a busy machine.
          testTimeout: 20_000,
        },
      },
      {
        // Component tests: *.test.tsx files run in jsdom. Still part of `pnpm test:unit`.
        extends: true,
        test: {
          name: 'unit-dom',
          include: ['src/**/*.test.tsx'],
          environment: 'jsdom',
          setupFiles: ['src/test/setup-dom.ts'],
        },
      },
      {
        extends: true,
        test: {
          name: 'int',
          include: ['src/**/*.int.test.ts'],
          environment: 'node',
          globalSetup: ['src/test/global-setup.ts'],
          fileParallelism: false,
        },
      },
    ],
  },
});
