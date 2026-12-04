import { randomUUID } from 'node:crypto';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { academicYear, fileCategory, libraryItem, libraryVersion, municipality, storedFile } from '@/db/schema';
import { nameKey } from '@/lib/name-key';
import { listPublicLibrary } from '@/server/library';
import { getTestDb, resetDb } from '@/test/db';

vi.mock('server-only', () => ({}));

const db = getTestDb();

// Synthetic data only.
const cityA = '74000000-0000-4000-8000-000000000001';
const cityB = '74000000-0000-4000-8000-000000000002';
const yearA = '74000000-0000-4000-8000-000000000011';

beforeEach(async () => {
  await resetDb(db);
  await db.insert(municipality).values([
    { id: cityA, slug: 'library-a', name: 'עיר א' },
    { id: cityB, slug: 'library-b', name: 'עיר ב' },
  ]);
  await db.insert(academicYear).values({
    id: yearA, municipalityId: cityA, label: 'שנה לבדיקה', startsOn: '2026-09-01', endsOn: '2027-08-31', isCurrent: true,
  });
});
afterAll(async () => {
  await resetDb(db);
});

async function category(name: string, values: Partial<typeof fileCategory.$inferInsert> = {}): Promise<string> {
  const id = randomUUID();
  await db.insert(fileCategory).values({ id, municipalityId: cityA, name, nameKey: nameKey(name), ...values });
  return id;
}

async function file(name: string, municipalityId = cityA): Promise<string> {
  const id = randomUUID();
  await db.insert(storedFile).values({
    id, municipalityId, storageKey: `SECRET-KEY-${id}`, originalName: name, contentType: 'application/pdf', size: 123,
    sha256: 'a'.repeat(64),
  });
  return id;
}

/** An item with one version per file name, the last one current. */
async function item(
  categoryId: string,
  title: string,
  values: Partial<typeof libraryItem.$inferInsert> = {},
  names = [`${title}.pdf`],
): Promise<{ id: string; files: string[] }> {
  const id = randomUUID();
  const municipalityId = values.municipalityId ?? cityA;
  await db.insert(libraryItem).values({ id, municipalityId, categoryId, title, visible: true, ...values });
  const files: string[] = [];
  for (const [index, name] of names.entries()) {
    const fileId = await file(name, municipalityId);
    files.push(fileId);
    await db.insert(libraryVersion).values({ itemId: id, fileId, version: index + 1 });
  }
  return { id, files };
}

const titles = async (search?: string) =>
  (await listPublicLibrary(db, cityA, search)).flatMap((group) => group.items.map((entry) => entry.title)).sort();

describe('listPublicLibrary', () => {
  it('is empty at first', async () => {
    expect(await listPublicLibrary(db, cityA)).toEqual([]);
  });

  it('shows only visible active items of active categories of this municipality', async () => {
    const shown = await category('טפסים');
    const onlyHidden = await category('פנימי');
    await category('ריק');
    const archived = await category('ישן', { status: 'archived' });
    const foreign = await category('של עיר ב', { municipalityId: cityB });
    await item(shown, 'גלוי');
    await item(shown, 'SECRET-hidden', { visible: false });
    await item(shown, 'SECRET-archived', { status: 'archived' });
    await item(onlyHidden, 'SECRET-only-hidden', { visible: false });
    await item(archived, 'SECRET-in-archived-category');
    await item(foreign, 'SECRET-foreign', { municipalityId: cityB });

    for (const search of [undefined, 'SECRET', '']) {
      const text = JSON.stringify(await listPublicLibrary(db, cityA, search));
      expect(text).not.toContain('SECRET-hidden');
      expect(text).not.toContain('SECRET-archived');
      expect(text).not.toContain('SECRET-only-hidden');
      expect(text).not.toContain('SECRET-in-archived');
      expect(text).not.toContain('SECRET-foreign');
      expect(text).not.toContain('SECRET-KEY');
    }
    const result = await listPublicLibrary(db, cityA);
    expect(result.map((group) => group.name)).toEqual(['טפסים']);
    expect(await titles()).toEqual(['גלוי']);
  });

  it('gives the current version only, with its public fields, and categories by name', async () => {
    const second = await category('ב קטגוריה');
    const first = await category('א קטגוריה');
    const versioned = await item(second, 'נוהל', { academicYearId: yearA, description: 'תיאור' }, ['ישן.pdf', 'חדש.pdf']);
    await item(first, 'ללא שנה');

    const result = await listPublicLibrary(db, cityA);
    expect(result.map((group) => group.name)).toEqual(['א קטגוריה', 'ב קטגוריה']);
    expect(result[1]).toEqual({
      id: second,
      name: 'ב קטגוריה',
      items: [
        {
          id: versioned.id,
          title: 'נוהל',
          description: 'תיאור',
          yearLabel: 'שנה לבדיקה',
          file: { id: versioned.files[1], name: 'חדש.pdf', contentType: 'application/pdf', size: 123 },
          updatedAt: expect.anything(),
        },
      ],
    });
    expect(result[0]?.items[0]).toMatchObject({ yearLabel: null, description: null });
    expect(JSON.stringify(result)).not.toContain(versioned.files[0]);
  });

  it('searches titles without regard to case, taking the term literally', async () => {
    const forms = await category('טפסים');
    await item(forms, 'Annual Report', { description: 'budget words' });
    await item(forms, 'טופס 100%');
    await item(forms, 'טופס אחר');

    expect(await titles('annual')).toEqual(['Annual Report']);
    expect(await titles('REPORT')).toEqual(['Annual Report']);
    expect(await titles('budget')).toEqual([]);
    expect(await titles('%')).toEqual(['טופס 100%']);
    expect(await titles('_')).toEqual([]);
    expect(await listPublicLibrary(db, cityA, 'אין כזה')).toEqual([]);
  });
});
