import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { getStorage } from './storage';

vi.mock('server-only', () => ({}));

const R2 = {
  R2_ACCOUNT_ID: 'synthetic-account',
  R2_ACCESS_KEY_ID: 'synthetic-key-id',
  R2_SECRET_ACCESS_KEY: 'synthetic-secret',
  R2_BUCKET: 'synthetic-bucket',
};
const env = (values: Record<string, string>) => values as unknown as NodeJS.ProcessEnv;

let dir: string;
beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'netanya-storage-'));
});
afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe('getStorage', () => {
  it('refuses in production without R2 or a folder', () => {
    expect(getStorage(env({ NODE_ENV: 'production' }))).toBeNull();
  });

  it.each(Object.keys(R2))('refuses in production when %s is missing', (missing) => {
    const partial: Record<string, string> = { ...R2, NODE_ENV: 'production' };
    delete partial[missing];
    expect(getStorage(env(partial))).toBeNull();
  });

  it('is available with all of R2, and in development without it', () => {
    expect(getStorage(env({ ...R2, NODE_ENV: 'production' }))).not.toBeNull();
    expect(getStorage(env({ NODE_ENV: 'development' }))).not.toBeNull();
  });

  it('keeps and returns the bytes in a local folder; an unknown key is null', async () => {
    const storage = getStorage(env({ NODE_ENV: 'production', FILE_STORAGE_DIR: dir }));
    if (!storage) throw new Error('No storage');
    const key = '5f0c1e9a-0000-4000-8000-000000000001';
    const content = new Uint8Array([1, 2, 3, 0, 255]);
    await storage.put(key, content, 'application/pdf');
    expect([...((await storage.get(key)) ?? [])]).toEqual([...content]);
    expect(await storage.get('5f0c1e9a-0000-4000-8000-0000000000ff')).toBeNull();
  });

  it('streams the same bytes from a local folder; an unknown key is null', async () => {
    const storage = getStorage(env({ NODE_ENV: 'production', FILE_STORAGE_DIR: dir }));
    if (!storage) throw new Error('No storage');
    const key = '5f0c1e9a-0000-4000-8000-000000000002';
    // Larger than one read chunk of a file stream.
    const content = Uint8Array.from({ length: 200_000 }, (_, index) => index % 251);
    await storage.put(key, content, 'application/pdf');
    const stream = await storage.stream(key);
    expect(stream).toBeInstanceOf(ReadableStream);
    const read = new Uint8Array(await new Response(stream).arrayBuffer());
    expect(Buffer.from(read).equals(Buffer.from(content))).toBe(true);
    expect(await storage.stream('5f0c1e9a-0000-4000-8000-0000000000fe')).toBeNull();
  });
});
