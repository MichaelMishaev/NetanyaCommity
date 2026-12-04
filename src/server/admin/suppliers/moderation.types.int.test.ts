import { readFileSync, readdirSync } from 'node:fs';
import { sql } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { municipality } from '@/db/schema';
import { realData } from '@/db/seed/data';
import { createSupplier, getSupplier, updateSupplier } from '@/server/suppliers/service';
import { countRows, insertCategory, linkedCategoryIds } from '@/test/categories';
import { getTestDb, resetDb } from '@/test/db';
import { moderateSupplier } from './moderation';

// Findings of the adversarial review. Synthetic data only.
const db = getTestDb();
const city = '9b000000-0000-4000-8000-000000000001';
const sound = '9b000000-0000-4000-8000-0000000000a1';
const base = {
  name: 'ספק ותיק', address: '', phone: '', note: '', editorName: '',
  categoryIds: [sound], newCategory: '', confirmedNewCategory: '',
};

beforeEach(async () => {
  await resetDb(db);
  await db.insert(municipality).values({ id: city, slug: 'netanya', name: 'עיר בדיקה' });
});

describe('hiding an edit of a vendor that was saved before types existed', () => {
  it('does not leave the types that the hidden edit added', async () => {
    await insertCategory(db, { id: sound, municipalityId: city, name: 'הגברה', sortOrder: 1 });
    const created = await createSupplier(db, city, base);
    if (!created.ok) throw new Error('Expected a synthetic vendor');
    const { id } = created;
    // As a row written before types: no links, no recorded types.
    await db.execute(sql`DELETE FROM supplier_category_link`);
    await db.execute(sql`UPDATE supplier_revision SET category_ids = '{}'`);
    expect(await updateSupplier(db, city, id, 1, {
      ...base, newCategory: 'סוג פוגעני', confirmedNewCategory: 'סוג פוגעני',
    })).toMatchObject({ ok: true });

    expect(await moderateSupplier(db, city, {
      action: 'hide', id, version: 2, revision: 2, replacement: 1, reason: 'בדיקה',
    })).toEqual({ ok: true });

    expect(await linkedCategoryIds(db, id)).toEqual([]);
    expect((await getSupplier(db, city, id))?.categoryIds).toEqual([]);
  });
});

describe('renaming and creating at the same moment', () => {
  it('never deadlocks when both name the same new type and vendor', async () => {
    await insertCategory(db, { id: sound, municipalityId: city, name: 'הגברה', sortOrder: 1 });
    for (let round = 0; round < 8; round += 1) {
      const created = await createSupplier(db, city, { ...base, name: `ספק מקורי ${round}` });
      if (!created.ok) throw new Error('Expected a synthetic vendor');
      const clash = {
        ...base, name: `ספק מתנגש ${round}`, categoryIds: [],
        newCategory: `סוג מתנגש ${round}`, confirmedNewCategory: `סוג מתנגש ${round}`,
      };
      const results = await Promise.all([
        updateSupplier(db, city, created.id, 1, clash),
        createSupplier(db, city, clash),
      ]);
      expect(results.map((result) => result.ok).sort()).toEqual([false, true]);
    }
  });
});

describe('the data migration that gives an existing city its types', () => {
  const file = readdirSync('drizzle').find((name) => /^0007_.*\.sql$/.test(name));
  const run = () => db.execute(sql.raw(readFileSync(`drizzle/${file}`, 'utf8')));

  it('adds the nine seeded types in order, and nothing on a second run', async () => {
    await run();
    await run();

    const rows = await db.execute<{ name: string; icon: string; hue: string }>(
      sql`SELECT name, icon, hue FROM supplier_category ORDER BY sort_order`,
    );
    expect([...rows]).toEqual(realData.categories);
    expect(await countRows(db, 'supplier_category')).toBe(9);
  });
});
