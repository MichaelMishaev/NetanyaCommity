import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { municipality } from '@/db/schema';
import { createSupplier } from '@/server/suppliers/service';
import { insertCategory } from '@/test/categories';
import { getTestDb, resetDb } from '@/test/db';
import { loadDirectory } from './data';

vi.mock('server-only', () => ({}));
vi.mock('@/db/client', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/db/client')>();
  return { ...original, getDb: () => getTestDb() };
});

const city = '5d000000-0000-4000-8000-000000000001';
const type = '5d000000-0000-4000-8000-0000000000a1';
const db = getTestDb();

beforeEach(async () => {
  vi.stubEnv('MUNICIPALITY_SLUG', 'directory');
  await resetDb(db);
  await db.insert(municipality).values({ id: city, slug: 'directory', name: 'עיר בדיקה' });
  await insertCategory(db, { id: type, municipalityId: city, name: 'סוג בדיקה', sortOrder: 1 });
});
afterEach(() => vi.unstubAllEnvs());

describe('loadDirectory', () => {
  it('returns the vendors with their types, and the type list', async () => {
    const created = await createSupplier(db, city, {
      name: 'ספק בדיקה', address: '', phone: '', note: 'הערה', editorName: '',
      categoryIds: [type], newCategory: '', confirmedNewCategory: '',
    });
    if (!created.ok) throw new Error('Expected a synthetic vendor');

    await expect(loadDirectory()).resolves.toEqual({
      kind: 'ok',
      data: {
        suppliers: [{ id: created.id, name: 'ספק בדיקה', address: null, phone: null, note: 'הערה', categoryIds: [type] }],
        categories: [{ id: type, name: 'סוג בדיקה', icon: 'bag', hue: 'amber' }],
      },
    });
  });
});
