import { and, asc, eq, isNull, ne, or, sql } from 'drizzle-orm';
import type { Db } from '@/db/client';
import { academicYear, fileCategory, libraryItem, libraryVersion, storedFile } from '@/db/schema';
import { nameKey } from '@/lib/name-key';
import type { FileInfo } from './contracts';

/** Public reads of the file library, scoped to the municipality. */

export type PublicLibraryItem = {
  id: string; title: string; description: string | null; yearLabel: string | null; file: FileInfo; updatedAt: Date;
};

/** Joined to `libraryItem`: only the version with the item's highest number, which is its current file. */
export const isCurrentVersion = sql`${libraryVersion.version} = (SELECT max(v.version) FROM library_version v WHERE v.item_id = ${libraryItem.id})`;

/**
 * Whether the item was saved, before D-046, in a category that was then archived. Such an item was not public and
 * removing categories must not publish it. For queries that left join `fileCategory`.
 */
export const inArchivedCategory = sql<boolean>`coalesce(${fileCategory.status} = 'archived', false)`;

/**
 * What a visitor may see of the library: the one definition for the list and for a download. A visible, active
 * item that is not of an archived old category. For queries that left join `fileCategory`.
 */
export function publicItem(municipalityId: string) {
  return and(
    eq(libraryItem.municipalityId, municipalityId),
    eq(libraryItem.visible, true),
    eq(libraryItem.status, 'active'),
    or(isNull(fileCategory.id), ne(fileCategory.status, 'archived')),
  );
}

/**
 * The files by title, each with its current version. `search` keeps the items whose title contains it, compared
 * as names are (case and look-alike punctuation aside).
 */
export async function listPublicLibrary(db: Db, municipalityId: string, search?: string): Promise<PublicLibraryItem[]> {
  const rows = await db
    .select({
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
    .leftJoin(fileCategory, eq(fileCategory.id, libraryItem.categoryId))
    .innerJoin(libraryVersion, and(eq(libraryVersion.itemId, libraryItem.id), isCurrentVersion))
    .innerJoin(storedFile, eq(storedFile.id, libraryVersion.fileId))
    .leftJoin(academicYear, eq(academicYear.id, libraryItem.academicYearId))
    .where(publicItem(municipalityId))
    .orderBy(sql`${libraryItem.title} COLLATE "he-IL-x-icu"`, asc(libraryItem.id));

  // Matched in memory: the term is taken literally and never reaches the database.
  // A repeated query parameter arrives as an array: that is no search.
  const wanted = typeof search === 'string' ? nameKey(search) : '';
  return rows
    .filter((row) => wanted === '' || nameKey(row.title).includes(wanted))
    .map(({ fileId, fileName, contentType, size, ...item }) => ({
      ...item,
      file: { id: fileId, name: fileName, contentType, size },
    }));
}
