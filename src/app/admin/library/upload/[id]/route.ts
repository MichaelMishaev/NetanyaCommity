import { getDb } from '@/db/client';
import { addVersion, getAdminLibraryItem } from '@/server/admin/library/service';
import { storeUpload } from '@/server/files/store';
import { readUpload } from '@/server/files/upload-request';
import { resolveMunicipality } from '@/server/municipality';
import { back, guarded, saved } from '../respond';

/**
 * A new version of an item's file: multipart field `file`. Answers 303 to the item's admin page, with
 * `?error=<LibraryUploadError>` when nothing was added; an unknown item is 404.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const notFound = () => new Response(null, { status: 404 });

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const upload = await readUpload(request);
  if (upload.kind === 'refused') return upload.response;
  const { id } = await params;
  // The id goes into the redirect's address, so nothing but a uuid may pass.
  if (!UUID.test(id)) return notFound();
  const page = `/admin/library/${id}`;
  if (upload.kind === 'too_large') return back(page, 'too_large');
  const { form } = upload;
  if (!form) return back(page, 'unreadable');

  return guarded(page, async () => {
    const db = getDb();
    const { id: municipalityId } = await resolveMunicipality(db);
    // Asked before the file is stored, so that an unknown item leaves nothing behind.
    if (!(await getAdminLibraryItem(db, municipalityId, id))) return notFound();

    const file = form.get('file');
    if (!(file instanceof File)) return back(page, 'empty');
    const stored = await storeUpload(db, municipalityId, file);
    if (!stored.ok) return back(page, stored.code);

    const result = await addVersion(db, municipalityId, id, stored.fileId);
    if (!result.ok) return result.reason === 'not_found' ? notFound() : back(page, 'failed');
    return saved(page);
  });
}
