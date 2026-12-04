import { and, eq, exists, or } from 'drizzle-orm';
import type { Db } from '@/db/client';
import { fileCategory, libraryItem, libraryVersion, protocol, storedFile } from '@/db/schema';
import { isCurrentVersion, publicItem } from '../library';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type Download = { storageKey: string; name: string; contentType: string; size: number };

/**
 * The stored file a caller may download, or null. Always of this municipality. The admin: any of its files. A
 * visitor: only the current file of a visible, active library item in an active category, or the file of a
 * visible, active protocol.
 */
export async function findDownload(
  db: Db,
  municipalityId: string,
  fileId: string,
  admin: boolean,
): Promise<Download | null> {
  // Ids come from URLs; a malformed one names no file (and must not reach Postgres as a uuid).
  if (!UUID.test(fileId)) return null;

  const published = or(
    exists(
      db
        .select({ id: libraryItem.id })
        .from(libraryVersion)
        .innerJoin(libraryItem, eq(libraryItem.id, libraryVersion.itemId))
        .innerJoin(fileCategory, eq(fileCategory.id, libraryItem.categoryId))
        .where(and(eq(libraryVersion.fileId, storedFile.id), isCurrentVersion, publicItem(municipalityId))),
    ),
    exists(
      db
        .select({ id: protocol.id })
        .from(protocol)
        .where(
          and(
            eq(protocol.fileId, storedFile.id),
            eq(protocol.municipalityId, municipalityId),
            eq(protocol.visible, true),
            eq(protocol.status, 'active'),
          ),
        ),
    ),
  );

  const [found] = await db
    .select({
      storageKey: storedFile.storageKey,
      name: storedFile.originalName,
      contentType: storedFile.contentType,
      size: storedFile.size,
    })
    .from(storedFile)
    .where(
      and(eq(storedFile.id, fileId), eq(storedFile.municipalityId, municipalityId), admin ? undefined : published),
    );
  return found ?? null;
}
