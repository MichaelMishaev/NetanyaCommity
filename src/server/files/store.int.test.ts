import { createHash } from 'node:crypto';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { municipality, storedFile } from '@/db/schema';
import { getTestDb, resetDb } from '@/test/db';
import { getStorage } from './storage';
import { storeUpload } from './store';

vi.mock('server-only', () => ({}));

const db = getTestDb();
const city = '73000000-0000-4000-8000-000000000001';
const PDF = new TextEncoder().encode('%PDF-1.7\nsynthetic\n%%EOF\n');

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'netanya-store-'));
  vi.stubEnv('FILE_STORAGE_DIR', dir);
  for (const name of ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET']) vi.stubEnv(name, undefined);
  await resetDb(db);
  await db.insert(municipality).values({ id: city, slug: 'store-a', name: 'עיר א' });
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(dir, { recursive: true, force: true });
});
afterAll(async () => {
  await resetDb(db);
});

const rows = () => db.select().from(storedFile);
const blobs = async () => (await readdir(dir, { recursive: true, withFileTypes: true })).filter((entry) => entry.isFile());

describe('storeUpload', () => {
  it('writes the blob under a random key and records what the server found, not what the browser said', async () => {
    const result = await storeUpload(db, city, new File([PDF], '../דוח שנתי.pdf', { type: 'text/html' }));
    expect(result).toMatchObject({ ok: true });
    const [row, ...rest] = await rows();
    expect(rest).toHaveLength(0);
    expect(row).toMatchObject({
      id: result.ok ? result.fileId : '',
      municipalityId: city,
      originalName: 'דוח שנתי.pdf',
      contentType: 'application/pdf',
      size: PDF.length,
      sha256: createHash('sha256').update(PDF).digest('hex'),
    });
    expect(row?.storageKey).not.toContain('דוח');
    expect([...((await getStorage()?.get(row?.storageKey ?? '')) ?? [])]).toEqual([...PDF]);
  });

  it('never overwrites: the same file twice is two blobs', async () => {
    await storeUpload(db, city, new File([PDF], 'a.pdf'));
    await storeUpload(db, city, new File([PDF], 'a.pdf'));
    expect(new Set((await rows()).map((row) => row.storageKey)).size).toBe(2);
  });

  it.each([
    ['empty', new File([], 'a.pdf')],
    ['type_not_allowed', new File(['<html></html>'], 'a.html')],
    ['content_mismatch', new File(['<html></html>'], 'a.pdf', { type: 'application/pdf' })],
  ])('%s: writes no blob and no row', async (code, file) => {
    expect(await storeUpload(db, city, file)).toEqual({ ok: false, code });
    expect(await rows()).toHaveLength(0);
    expect(await blobs()).toHaveLength(0);
  });

  it('refuses in production without storage', async () => {
    vi.stubEnv('FILE_STORAGE_DIR', undefined);
    vi.stubEnv('NODE_ENV', 'production');
    expect(await storeUpload(db, city, new File([PDF], 'a.pdf'))).toEqual({ ok: false, code: 'no_storage' });
    expect(await rows()).toHaveLength(0);
  });
});
