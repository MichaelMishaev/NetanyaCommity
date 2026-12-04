import { and, desc, eq } from 'drizzle-orm';
import type { Db } from '@/db/client';
import { event, protocol, storedFile } from '@/db/schema';
import { israelParts } from '@/lib/israel-time';
import type { FileInfo } from './contracts';

/**
 * Public reads of meeting protocols, scoped to the municipality, of every academic year. Only visible, active
 * protocols are ever read: a hidden or archived one cannot be told apart from one that does not exist.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** `id` is the protocol's; `title` is the meeting's; `date` is `YYYY-MM-DD` in Israel. */
export type PublicProtocolItem = {
  id: string; eventId: string; title: string; date: string; hasFile: boolean;
};
export type PublicProtocol = PublicProtocolItem & { body: string | null; file: FileInfo | null };

function readPublished(db: Db, municipalityId: string, protocolId?: string) {
  return db
    .select({
      id: protocol.id,
      eventId: protocol.eventId,
      title: event.title,
      startsAt: event.startsAt,
      fileId: protocol.fileId,
    })
    .from(protocol)
    .innerJoin(event, eq(event.id, protocol.eventId))
    .where(
      and(
        eq(protocol.municipalityId, municipalityId),
        eq(protocol.visible, true),
        eq(protocol.status, 'active'),
        protocolId === undefined ? undefined : eq(protocol.id, protocolId),
      ),
    )
    .orderBy(desc(event.startsAt), desc(protocol.id));
}

function item({ startsAt, fileId, ...row }: Awaited<ReturnType<typeof readPublished>>[number]): PublicProtocolItem {
  return { ...row, date: israelParts(startsAt).date, hasFile: fileId !== null };
}

/** Newest meeting first. */
export async function listPublicProtocols(db: Db, municipalityId: string): Promise<PublicProtocolItem[]> {
  return (await readPublished(db, municipalityId)).map(item);
}

export async function getPublicProtocol(
  db: Db,
  municipalityId: string,
  protocolId: string,
): Promise<PublicProtocol | null> {
  // Ids come from URLs; a malformed one names no protocol (and must not reach Postgres as a uuid).
  if (!UUID.test(protocolId)) return null;
  const [row] = await readPublished(db, municipalityId, protocolId);
  if (!row) return null;
  // Its own read, repeating the conditions: a protocol hidden since the first read gives nothing away.
  const [content] = await db
    .select({
      body: protocol.body,
      fileId: storedFile.id,
      name: storedFile.originalName,
      contentType: storedFile.contentType,
      size: storedFile.size,
    })
    .from(protocol)
    .leftJoin(storedFile, eq(storedFile.id, protocol.fileId))
    .where(and(eq(protocol.id, row.id), eq(protocol.visible, true), eq(protocol.status, 'active')));
  if (!content) return null;
  const { body, fileId, name, contentType, size } = content;
  const file = fileId !== null && name !== null && contentType !== null && size !== null
    ? { id: fileId, name, contentType, size }
    : null;
  return { ...item(row), hasFile: file !== null, body, file };
}
