import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const migrateDb = vi.hoisted(() => vi.fn(async () => {}));
vi.mock('@/db/migrate', () => ({ migrateDb }));

import globalSetup from './global-setup';

const saved = { test: process.env.TEST_DATABASE_URL, main: process.env.DATABASE_URL };

beforeEach(() => {
  migrateDb.mockClear();
  process.env.DATABASE_URL = 'postgres://u:p@localhost:5433/netanya';
});

afterEach(() => {
  for (const [key, value] of [['TEST_DATABASE_URL', saved.test], ['DATABASE_URL', saved.main]] as const) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

describe('integration global setup', () => {
  it('refuses a database whose name is not *_test or *_e2e, before migrating anything', async () => {
    process.env.TEST_DATABASE_URL = 'postgres://u:p@localhost:5433/netanya_prod';

    await expect(globalSetup()).rejects.toThrow(/_test or _e2e/);
    expect(migrateDb).not.toHaveBeenCalled();
  });

  it('refuses the main DATABASE_URL, before migrating anything', async () => {
    process.env.TEST_DATABASE_URL = process.env.DATABASE_URL;

    await expect(globalSetup()).rejects.toThrow(/must not equal DATABASE_URL/);
    expect(migrateDb).not.toHaveBeenCalled();
  });

  it('migrates a *_test database', async () => {
    process.env.TEST_DATABASE_URL = 'postgres://u:p@localhost:5433/netanya_test';

    await globalSetup();

    expect(migrateDb).toHaveBeenCalledWith('postgres://u:p@localhost:5433/netanya_test');
  });
});
