import { and, asc, eq, sql } from 'drizzle-orm';
import type { Db } from '@/db/client';
import { academicYear, fileCategory, libraryItem, libraryVersion, storedFile } from '@/db/schema';
import { nameKey } from '@/lib/name-key';
import type { FileInfo } from './contracts';

/** Public reads of the file library, scoped to the municipality. */

export type PublicLibraryItem = {
  id: string; title: string; description: string | null; yearLabel: string | null; file: FileInfo; updatedAt: Date;
};
export type PublicLibraryCategory = { id: string; name: string; items: PublicLibraryItem[] };

/** Joined to `libraryItem`: only the version with the item's highest number, which is its current file. */
export const isCurrentVersion = sql`${libraryVersion.version} = (SELECT max(v.version) FROM library_version v WHERE v.item_id = ${libraryItem.id})`;

/**
 * What a visitor may see of the library: the one definition for the list and for a download. A visible, active
 * item of an active category.
 */
export function publicItem(municipalityId: string) {
  return and(
    eq(libraryItem.municipalityId, municipalityId),
    eq(libraryItem.visible, true),
    eq(libraryItem.status, 'active'),
    eq(fileCategory.status, 'active'),
  );
}

/**
 * The categories with something to show, by name, each with its items by title and their current file. `search`
 * keeps the items whose title contains it, compared as names are (case and look-alike punctuation aside).
 */
export async function listPublicLibrary(
  db: Db,
  municipalityId: string,
  search?: string,
): Promise<PublicLibraryCategory[]> {
  const rows = await db
    .select({
      categoryId: fileCategory.id,
      categoryName: fileCategory.name,
      id: libraryItem.id,
      title: libraryItem.title,
      description: libraryItem.description,
      yearLabel: academicYear.label,
      updatedAt: libraryItem.updatedAt,
      fileId: storedFile.id,
      fileName: storedFile.originalName,
      contentType: storedFile.contentType,
      size: storedFile.size,
    })
    .from(libraryItem)
    .innerJoin(fileCategory, eq(fileCategory.id, libraryItem.categoryId))
    .innerJoin(libraryVersion, and(eq(libraryVersion.itemId, libraryItem.id), isCurrentVersion))
    .innerJoin(storedFile, eq(storedFile.id, libraryVersion.fileId))
    .leftJoin(academicYear, eq(academicYear.id, libraryItem.academicYearId))
    .where(publicItem(municipalityId))
    .orderBy(
      sql`${fileCategory.name} COLLATE "he-IL-x-icu"`,
      asc(fileCategory.id),
      sql`${libraryItem.title} COLLATE "he-IL-x-icu"`,
      asc(libraryItem.id),
    );

  // Matched in memory: the term is taken literally and never reaches the database.
  // A repeated query parameter arrives as an array: that is no search.
  const wanted = typeof search === 'string' ? nameKey(search) : '';
  const categories = new Map<string, PublicLibraryCategory>();
  for (const { categoryId, categoryName, fileId, fileName, contentType, size, ...item } of rows) {
    if (wanted !== '' && !nameKey(item.title).includes(wanted)) continue;
    let category = categories.get(categoryId);
    if (!category) {
      category = { id: categoryId, name: categoryName, items: [] };
      categories.set(categoryId, category);
    }
    category.items.push({ ...item, file: { id: fileId, name: fileName, contentType, size } });
  }
  return [...categories.values()];
}
