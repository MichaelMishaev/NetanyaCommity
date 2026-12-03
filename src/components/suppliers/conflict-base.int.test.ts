import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { municipality } from '@/db/schema';
import { moderateSupplier } from '@/server/admin/suppliers/moderation';
import { createSupplier, updateSupplier } from '@/server/suppliers/service';
import { getTestDb, resetDb } from '@/test/db';
import { loadRevisionFields } from './data';

vi.mock('server-only', () => ({}));
vi.mock('@/db/client', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/db/client')>();
  return { ...original, getDb: () => getTestDb() };
});

const city = '5c000000-0000-4000-8000-000000000001';
const original = { name: 'ספק בדיקה מקורי', address: 'כתובת בדיקה 1', phone: '09-1234567', editorName: '' };
const safe = { name: 'ספק בדיקה מתוקן', address: 'כתובת בדיקה 2', phone: '09-2345678', editorName: '' };
const db = getTestDb();

beforeEach(async () => {
  vi.stubEnv('MUNICIPALITY_SLUG', 'conflict-base');
  await resetDb(db);
  await db.insert(municipality).values({ id: city, slug: 'conflict-base', name: 'עיר בדיקה' });
});
afterEach(() => vi.unstubAllEnvs());

describe('vendor conflict base privacy', () => {
  it('omits a hidden revision and an identical historical copy while keeping the safe base', async () => {
    const created = await createSupplier(db, city, original);
    if (!created.ok) throw new Error('Expected a synthetic vendor');
    const { id } = created;
    expect(await updateSupplier(db, city, id, 1, safe)).toMatchObject({ ok: true });
    expect(await updateSupplier(db, city, id, 2, original)).toMatchObject({ ok: true });
    expect(await moderateSupplier(db, city, {
      action: 'hide', id, version: 3, revision: 1, replacement: 2, reason: 'בדיקת פרטיות',
    })).toEqual({ ok: true });

    await expect(loadRevisionFields(id, 1)).resolves.toBeNull();
    await expect(loadRevisionFields(id, 3)).resolves.toBeNull();
    await expect(loadRevisionFields(id, 2)).resolves.toEqual({
      name: safe.name, address: safe.address, phone: safe.phone,
    });
  });

  it('omits base snapshots when the vendor is archived', async () => {
    const created = await createSupplier(db, city, safe);
    if (!created.ok) throw new Error('Expected a synthetic vendor');
    const { id } = created;
    expect(await moderateSupplier(db, city, {
      action: 'archive', id, version: 1, reason: 'בדיקת פרטיות',
    })).toEqual({ ok: true });

    await expect(loadRevisionFields(id, 1)).resolves.toBeNull();
  });
});
