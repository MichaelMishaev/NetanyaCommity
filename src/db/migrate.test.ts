import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { migrateDb } from './migrate';

// The URL is never used: the folder is checked before any connection is made.
const URL = 'postgres://nobody:nobody@127.0.0.1:1/never_connected_test';

const created: string[] = [];
function tempFolder(): string {
  const folder = mkdtempSync(join(tmpdir(), 'migrations-'));
  created.push(folder);
  return folder;
}

afterEach(() => {
  for (const folder of created.splice(0)) rmSync(folder, { recursive: true, force: true });
});

describe('migrateDb', () => {
  it('fails loudly when the migrations folder does not exist', async () => {
    await expect(migrateDb(URL, join(tempFolder(), 'missing'))).rejects.toThrow(/Migrations not found.*_journal\.json/);
  });

  it('fails loudly when the folder is empty (no meta/_journal.json)', async () => {
    await expect(migrateDb(URL, tempFolder())).rejects.toThrow(/Migrations not found/);
  });

  it('fails loudly when meta/ exists but the journal does not', async () => {
    const folder = tempFolder();
    mkdirSync(join(folder, 'meta'));
    writeFileSync(join(folder, 'meta', '0000_snapshot.json'), '{}');

    await expect(migrateDb(URL, folder)).rejects.toThrow(/Migrations not found/);
  });
});
