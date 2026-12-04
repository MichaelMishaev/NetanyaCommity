import { createHash, randomUUID } from 'node:crypto';
import type { Db } from '@/db/client';
import { storedFile } from '@/db/schema';
import { LIBRARY_LIMITS } from '../contracts';
import { checkUpload, type CheckCode } from './check';
import { getStorage } from './storage';

export type UploadCode = CheckCode | 'no_storage';
export type StoreResult = { ok: true; fileId: string } | { ok: false; code: UploadCode };

/**
 * Keeps one uploaded file: checked, written under a random key, then recorded. Nothing the sender names becomes
 * part of the key. Callers check the session first. A failed write throws.
 */
export async function storeUpload(db: Db, municipalityId: string, file: File): Promise<StoreResult> {
  // Before the bytes are read into memory.
  if (file.size > LIBRARY_LIMITS.bytes) return { ok: false, code: 'too_large' };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const checked = checkUpload(file.name, bytes);
  if (!checked.ok) return checked;
  const storage = getStorage();
  if (!storage) return { ok: false, code: 'no_storage' };

  const storageKey = `${municipalityId}/${randomUUID()}`;
  await storage.put(storageKey, bytes, checked.contentType);
  const [created] = await db
    .insert(storedFile)
    .values({
      municipalityId,
      storageKey,
      originalName: checked.name,
      contentType: checked.contentType,
      size: bytes.length,
      sha256: createHash('sha256').update(bytes).digest('hex'),
    })
    .returning({ id: storedFile.id });
  if (!created) throw new Error('stored file insert returned no row');
  return { ok: true, fileId: created.id };
}
