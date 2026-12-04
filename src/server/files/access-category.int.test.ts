import { randomUUID } from 'node:crypto';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fileCategory, libraryItem, libraryVersion, municipality, storedFile } from '@/db/schema';
import { nameKey } from '@/lib/name-key';
import { getTestDb, resetDb } from '@/test/db';
import { findDownload } from './access';

vi.mock('server-only', () => ({}));

const db = getTestDb();

// Synthetic data only.
const city = '77000000-0000-4000-8000-000000000001';

beforeEach(async () => {
  await resetDb(db);
  await db.insert(municipality).values({ id: city, slug: 'access-category', name: 'עיר א' });
});
afterAll(async () => {
  await resetDb(db);
});

describe('a download from an archived category', () => {
  it('is not found for a visitor, as it is gone from the public list, and is still the admin’s', async () => {
    const categoryId = randomUUID();
    const itemId = randomUUID();
    const fileId = randomUUID();
    await db
      .insert(fileCategory)
      .values({ id: categoryId, municipalityId: city, name: 'טפסים', nameKey: nameKey('טפסים') });
    await db.insert(storedFile).values({
      id: fileId, municipalityId: city, storageKey: fileId, originalName: 'a.pdf', contentType: 'application/pdf',
      size: 10, sha256: 'a'.repeat(64),
    });
    await db
      .insert(libraryItem)
      .values({ id: itemId, municipalityId: city, categoryId, title: 'נוהל', visible: true });
    await db.insert(libraryVersion).values({ itemId, fileId, version: 1 });
    expect(await findDownload(db, city, fileId, false)).not.toBeNull();

    await db.update(fileCategory).set({ status: 'archived' });

    expect(await findDownload(db, city, fileId, false)).toBeNull();
    expect(await findDownload(db, city, fileId, true)).not.toBeNull();
  });
});
