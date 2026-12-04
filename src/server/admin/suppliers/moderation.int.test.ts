import { eq, sql } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { auditLog, municipality, supplier } from '@/db/schema';
import {
  createSupplier,
  getSupplier,
  listSupplierRevisions,
  listSuppliers,
  updateSupplier,
} from '@/server/suppliers/service';
import {
  insertCategory,
  linkedCategoryIds,
  storedRevisionCategoryIds,
} from '@/test/categories';
import { getTestDb, resetDb } from '@/test/db';
import { getAdminSupplier, moderateSupplier, sameSnapshot } from './moderation';

const db = getTestDb();
const cityA = '58000000-0000-4000-8000-000000000001';
const cityB = '58000000-0000-4000-8000-000000000002';
const type1 = '58000000-0000-4000-8000-0000000000a1';
const type2 = '58000000-0000-4000-8000-0000000000a2';
const type3 = '58000000-0000-4000-8000-0000000000a3';
const typed = { note: '', categoryIds: [type1], newCategory: '', confirmedNewCategory: '' };
const original = { ...typed, name: 'ספק בדיקה מקורי', address: 'כתובת בדיקה 1', phone: '09-1234567', editorName: 'עורך ראשון' };
const revised = { ...typed, name: 'ספק בדיקה מעודכן', address: 'כתובת בדיקה 2', phone: '09-2345678', editorName: 'עורך שני' };
const originalFields = { name: original.name, address: original.address, phone: original.phone, note: null, categoryIds: [type1] };
const revisedFields = { name: revised.name, address: revised.address, phone: revised.phone, note: null, categoryIds: [type1] };
const reason = 'תיקון שהוזן במסגרת הבדיקה';

function moderate(input: Parameters<typeof moderateSupplier>[2], city = cityA) {
  return moderateSupplier(db, city, input);
}

async function seedVendor() {
  const created = await createSupplier(db, cityA, original);
  if (!created.ok) throw new Error('Expected to create a synthetic vendor');
  expect(await updateSupplier(db, cityA, created.id, 1, revised)).toMatchObject({ ok: true, changed: true });
  return created.id;
}

function auditFor(id: string) {
  return db.select().from(auditLog).where(eq(auditLog.targetId, id));
}

beforeEach(async () => {
  await resetDb(db);
  await db.insert(municipality).values([
    { id: cityA, slug: 'moderation-a', name: 'עיר בדיקה א' },
    { id: cityB, slug: 'moderation-b', name: 'עיר בדיקה ב' },
  ]);
  await insertCategory(db, { id: type1, municipalityId: cityA, name: 'סוג אחד', sortOrder: 1 });
  await insertCategory(db, { id: type2, municipalityId: cityA, name: 'סוג שני', sortOrder: 2 });
  await insertCategory(db, { id: type3, municipalityId: cityA, name: 'סוג שלישי', sortOrder: 3 });
});

describe('vendor moderation at launch (F04-M02–M06)', () => {
  it('keeps an archived duplicate reserved without giving the public an unavailable detail link', async () => {
    const id = await seedVendor();
    await db.update(supplier).set({ status: 'archived' }).where(eq(supplier.id, id));

    expect(await createSupplier(db, cityA, revised)).toMatchObject({
      ok: false, reason: 'duplicate', existingId: null,
    });
    expect(await getSupplier(db, cityA, id)).toBeNull();
    expect(await listSupplierRevisions(db, cityA, id)).toHaveLength(2);
  });

  it('archives an entry, retains its private history, and does not apply a replay twice', async () => {
    const id = await seedVendor();
    const input = { action: 'archive' as const, id, version: 2, reason };

    expect(await moderate(input)).toMatchObject({ ok: true });
    expect(await listSuppliers(db, cityA)).toEqual([]);
    expect(await getSupplier(db, cityA, id)).toBeNull();
    expect(await updateSupplier(db, cityA, id, 2, original)).toMatchObject({ ok: false });
    expect(await listSupplierRevisions(db, cityA, id)).toEqual(expect.arrayContaining([
      expect.objectContaining({ revision: 1, ...originalFields }),
      expect.objectContaining({ revision: 2, ...revisedFields }),
    ]));
    expect(await auditFor(id)).toEqual([expect.objectContaining({ municipalityId: cityA, actor: 'admin' })]);

    await moderate(input);
    expect(await auditFor(id)).toHaveLength(1);
  });

  it('restores a safe revision as a new version and leaves the original snapshots intact', async () => {
    const id = await seedVendor();
    const before = await listSupplierRevisions(db, cityA, id);

    expect(await moderate({ action: 'revert', id, version: 2, revision: 1, reason })).toMatchObject({ ok: true });
    expect(await getSupplier(db, cityA, id)).toMatchObject({ version: 3, ...originalFields });
    const after = await listSupplierRevisions(db, cityA, id);
    expect(after[0]).toMatchObject({ revision: 3, ...originalFields });
    expect(after.slice(1)).toEqual(before);
    expect(await auditFor(id)).toEqual([expect.objectContaining({ municipalityId: cityA, actor: 'admin' })]);
  });

  it('preserves a hidden snapshot privately and refuses to re-publish it by reverting', async () => {
    const id = await seedVendor();
    expect(await moderate({ action: 'hide', id, version: 2, revision: 1, reason })).toMatchObject({ ok: true });

    const current = await getSupplier(db, cityA, id);
    expect(current).toMatchObject(revisedFields);
    if (!current) throw new Error('Hiding an old revision must leave the current vendor visible');
    expect(await moderate({ action: 'revert', id, version: current.version, revision: 1, reason }))
      .toMatchObject({ ok: false });
    expect(await getSupplier(db, cityA, id)).toEqual(current);
    expect(await listSupplierRevisions(db, cityA, id)).toEqual(expect.arrayContaining([
      expect.objectContaining({ revision: 1, ...originalFields }),
    ]));
    expect(await auditFor(id)).toHaveLength(1);
  });

  it('requires a replacement when hiding the current revision and applies a safe replacement atomically', async () => {
    const id = await seedVendor();
    const input = { action: 'hide' as const, id, version: 2, revision: 2, reason };

    expect(await moderate(input)).toMatchObject({ ok: false, reason: 'invalid' });
    expect(await getSupplier(db, cityA, id)).toMatchObject({ version: 2, ...revisedFields });
    expect(await auditFor(id)).toHaveLength(0);

    expect(await moderate({ ...input, replacement: 1 })).toMatchObject({ ok: true });
    expect(await getSupplier(db, cityA, id)).toMatchObject({ version: 3, ...originalFields });
    expect(await moderate({ action: 'revert', id, version: 3, revision: 2, reason })).toMatchObject({ ok: false });
    expect(await getSupplier(db, cityA, id)).toMatchObject({ version: 3, ...originalFields });
  });

  it('requires replacement for an unsafe snapshot that also appears in the current revision', async () => {
    const anonymousOriginal = { ...original, editorName: '' };
    const created = await createSupplier(db, cityA, anonymousOriginal);
    if (!created.ok) throw new Error('Expected to create a synthetic vendor');
    const { id } = created;
    expect(await updateSupplier(db, cityA, id, 1, { ...revised, editorName: '' }))
      .toMatchObject({ ok: true, changed: true });
    expect(await updateSupplier(db, cityA, id, 2, anonymousOriginal))
      .toMatchObject({ ok: true, changed: true });

    const hide = { action: 'hide' as const, id, version: 3, revision: 1, reason };
    expect(await moderate(hide)).toMatchObject({ ok: false, reason: 'invalid' });
    expect(await getSupplier(db, cityA, id)).toMatchObject({ version: 3, ...originalFields });
    expect(await auditFor(id)).toHaveLength(0);

    expect(await moderate({ ...hide, replacement: 2 })).toMatchObject({ ok: true });
    expect(await getSupplier(db, cityA, id)).toMatchObject({ version: 4, ...revisedFields });
    expect(await moderate({ action: 'revert', id, version: 4, revision: 3, reason }))
      .toMatchObject({ ok: false });
    expect(await getSupplier(db, cityA, id)).toMatchObject({ version: 4, ...revisedFields });
  });

  it('refuses cross-municipality and stale writes without changing the row or its history', async () => {
    const id = await seedVendor();
    const before = await listSupplierRevisions(db, cityA, id);

    expect(await moderate({ action: 'archive', id, version: 2, reason }, cityB))
      .toMatchObject({ ok: false, reason: 'not_found' });
    expect(await moderate({ action: 'archive', id, version: 1, reason }))
      .toMatchObject({ ok: false, reason: 'conflict' });
    expect(await getSupplier(db, cityA, id)).toMatchObject({ version: 2, ...revisedFields });
    expect(await listSupplierRevisions(db, cityA, id)).toEqual(before);
    expect(await auditFor(id)).toHaveLength(0);
  });

  it('rolls back a revert if writing its audit event fails', async () => {
    const id = await seedVendor();
    const before = await listSupplierRevisions(db, cityA, id);
    await db.execute(sql`ALTER TABLE audit_log ADD CONSTRAINT moderation_test_refuse_audit CHECK (false)`);
    try {
      const failed = await moderate({ action: 'revert', id, version: 2, revision: 1, reason })
        .then((result) => !result.ok, () => true);
      expect(failed).toBe(true);
    } finally {
      await db.execute(sql`ALTER TABLE audit_log DROP CONSTRAINT moderation_test_refuse_audit`);
    }
    expect(await getSupplier(db, cityA, id)).toMatchObject({ version: 2, ...revisedFields });
    expect(await listSupplierRevisions(db, cityA, id)).toEqual(before);
    expect(await auditFor(id)).toHaveLength(0);
  });

  it('allows just one moderation request when two start at the same version', async () => {
    const id = await seedVendor();
    const [revert, hide] = await Promise.all([
      moderate({ action: 'revert', id, version: 2, revision: 1, reason }),
      moderate({ action: 'hide', id, version: 2, revision: 1, reason }),
    ]);

    expect([revert, hide]).toEqual(expect.arrayContaining([
      { ok: true }, { ok: false, reason: 'conflict' },
    ]));
    expect(await getSupplier(db, cityA, id)).toMatchObject({ version: 3 });
    expect(await listSupplierRevisions(db, cityA, id)).toHaveLength(3);
    expect(await auditFor(id)).toHaveLength(1);
  });

  it('serializes a public edit against moderation at the same version', async () => {
    const id = await seedVendor();
    const publicEdit = { ...revised, address: 'כתובת בדיקה מקבילה 3' };
    const [revert, edit] = await Promise.all([
      moderate({ action: 'revert', id, version: 2, revision: 1, reason }),
      updateSupplier(db, cityA, id, 2, publicEdit),
    ]);

    expect(Number(revert.ok) + Number(edit.ok)).toBe(1);
    expect(revert.ok ? edit : revert).toMatchObject({ ok: false, reason: 'conflict' });
    expect(await getSupplier(db, cityA, id)).toMatchObject({
      version: 3, address: revert.ok ? original.address : publicEdit.address,
    });
    expect(await listSupplierRevisions(db, cityA, id)).toHaveLength(3);
    expect(await auditFor(id)).toHaveLength(revert.ok ? 1 : 0);
  });

  it.each(['revert', 'hide'] as const)('does not apply a replayed %s twice', async (action) => {
    const id = await seedVendor();
    const request = { action, id, version: 2, revision: 1, reason };
    expect(await moderate(request)).toMatchObject({ ok: true });
    const current = await getSupplier(db, cityA, id);
    const revisions = await listSupplierRevisions(db, cityA, id);
    const audit = await auditFor(id);

    expect(await moderate(request)).toMatchObject({ ok: false, reason: 'conflict' });
    expect(await getSupplier(db, cityA, id)).toEqual(current);
    expect(await listSupplierRevisions(db, cityA, id)).toEqual(revisions);
    expect(await auditFor(id)).toEqual(audit);
  });

  it('rolls back a revert if inserting its new revision fails', async () => {
    const id = await seedVendor();
    const before = await listSupplierRevisions(db, cityA, id);
    await db.execute(sql`
      ALTER TABLE supplier_revision ADD CONSTRAINT moderation_test_refuse_revision CHECK (revision <= 2)
    `);
    try {
      const failed = await moderate({ action: 'revert', id, version: 2, revision: 1, reason })
        .then((result) => !result.ok, () => true);
      expect(failed).toBe(true);
    } finally {
      await db.execute(sql`ALTER TABLE supplier_revision DROP CONSTRAINT moderation_test_refuse_revision`);
    }
    expect(await getSupplier(db, cityA, id)).toMatchObject({ version: 2, ...revisedFields });
    expect(await listSupplierRevisions(db, cityA, id)).toEqual(before);
    expect(await auditFor(id)).toHaveLength(0);
  });
});

describe('vendor moderation with note and types', () => {
  const first = { ...original, note: 'הערה ראשונה', categoryIds: [type2, type1] };
  const second = { ...original, note: 'הערה שנייה', categoryIds: [type3] };

  /** Revision 1 is `first`, revision 2 is `second`: they differ only in note and types. */
  async function seedTypedVendor() {
    const created = await createSupplier(db, cityA, first);
    if (!created.ok) throw new Error('Expected to create a synthetic vendor');
    expect(await updateSupplier(db, cityA, created.id, 1, second)).toMatchObject({ ok: true, changed: true });
    return created.id;
  }

  async function expectRestoredFirst(id: string) {
    expect(await getSupplier(db, cityA, id)).toMatchObject({ version: 3, note: 'הערה ראשונה', categoryIds: [type1, type2] });
    expect(await linkedCategoryIds(db, id)).toEqual([type1, type2]);
    expect(await storedRevisionCategoryIds(db, id, 3)).toEqual([type1, type2]);
    const [latest] = await listSupplierRevisions(db, cityA, id);
    expect(latest).toMatchObject({ revision: 3, note: 'הערה ראשונה', categoryIds: [type1, type2] });
  }

  it.each(['name', 'address', 'phone', 'note', 'categoryIds'] as const)('sameSnapshot tells snapshots apart by %s', (field) => {
    const snapshot = { name: 'א', address: 'ב', phone: '09-1234567', note: 'ג', categoryIds: [type1, type2] };
    expect(sameSnapshot(snapshot, { ...snapshot, categoryIds: [type1, type2] })).toBe(true);
    const changed = field === 'categoryIds' ? { ...snapshot, categoryIds: [type1] } : { ...snapshot, [field]: 'אחר' };
    expect(sameSnapshot(snapshot, changed)).toBe(false);
  });

  it('shows the admin the note and types of the vendor and of every revision', async () => {
    const id = await seedTypedVendor();

    const found = await getAdminSupplier(db, cityA, id);

    expect(found?.current).toMatchObject({ note: 'הערה שנייה', categoryIds: [type3] });
    expect(found?.revisions.map(({ revision, note, categoryIds }) => ({ revision, note, categoryIds: [...categoryIds].sort() }))).toEqual([
      { revision: 2, note: 'הערה שנייה', categoryIds: [type3] },
      { revision: 1, note: 'הערה ראשונה', categoryIds: [type1, type2] },
    ]);
  });

  it('revert restores the note and replaces the type links', async () => {
    const id = await seedTypedVendor();

    expect(await moderate({ action: 'revert', id, version: 2, revision: 1, reason })).toEqual({ ok: true });

    await expectRestoredFirst(id);
  });

  it('hide with a replacement restores the replacement note and types', async () => {
    const id = await seedTypedVendor();
    const hide = { action: 'hide' as const, id, version: 2, revision: 2, reason };

    expect(await moderate(hide)).toMatchObject({ ok: false, reason: 'invalid' });
    expect(await moderate({ ...hide, replacement: 1 })).toEqual({ ok: true });

    await expectRestoredFirst(id);
  });

  it('revert to a revision with no types recorded keeps the current types', async () => {
    const id = await seedTypedVendor();
    // A revision written before types existed.
    await db.execute(sql`
      UPDATE supplier_revision SET category_ids = '{}', note = NULL WHERE supplier_id = ${id}::uuid AND revision = 1
    `);

    expect(await moderate({ action: 'revert', id, version: 2, revision: 1, reason })).toEqual({ ok: true });

    expect(await getSupplier(db, cityA, id)).toMatchObject({ version: 3, note: null, categoryIds: [type3] });
    expect(await linkedCategoryIds(db, id)).toEqual([type3]);
    expect(await storedRevisionCategoryIds(db, id, 3)).toEqual([type3]);
  });

  it('archive keeps the note and types in its revision and keeps the links', async () => {
    const id = await seedTypedVendor();

    expect(await moderate({ action: 'archive', id, version: 2, reason })).toEqual({ ok: true });

    const [latest] = await listSupplierRevisions(db, cityA, id);
    expect(latest).toMatchObject({ revision: 3, note: 'הערה שנייה', categoryIds: [type3] });
    expect(await storedRevisionCategoryIds(db, id, 3)).toEqual([type3]);
    expect(await linkedCategoryIds(db, id)).toEqual([type3]);
  });

  it('a hidden revision does not block reverting to one that differs from it only in note or types', async () => {
    const id = await seedTypedVendor();
    expect(await updateSupplier(db, cityA, id, 2, { ...second, note: 'הערה שלישית' })).toMatchObject({ ok: true });
    expect(await moderate({ action: 'hide', id, version: 3, revision: 1, reason })).toEqual({ ok: true });

    expect(await moderate({ action: 'revert', id, version: 4, revision: 2, reason })).toEqual({ ok: true });
    expect(await getSupplier(db, cityA, id)).toMatchObject({ version: 5, note: 'הערה שנייה', categoryIds: [type3] });
  });

  it('rolls back the type links if a revert cannot write its audit event', async () => {
    const id = await seedTypedVendor();
    await db.execute(sql`ALTER TABLE audit_log ADD CONSTRAINT moderation_test_refuse_audit CHECK (false)`);
    try {
      const failed = await moderate({ action: 'revert', id, version: 2, revision: 1, reason })
        .then((result) => !result.ok, () => true);
      expect(failed).toBe(true);
    } finally {
      await db.execute(sql`ALTER TABLE audit_log DROP CONSTRAINT moderation_test_refuse_audit`);
    }
    expect(await linkedCategoryIds(db, id)).toEqual([type3]);
    expect(await getSupplier(db, cityA, id)).toMatchObject({ version: 2, note: 'הערה שנייה' });
  });
});
