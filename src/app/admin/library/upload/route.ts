import { getDb } from '@/db/client';
import { addItem, checkNewItem } from '@/server/admin/library/service';
import type { LibraryErrors, LibraryUploadError } from '@/server/admin/library/validation';
import { storeUpload } from '@/server/files/store';
import { readUpload } from '@/server/files/upload-request';
import { resolveMunicipality } from '@/server/municipality';
import { back, guarded, saved, text } from './respond';

/**
 * A new library item with its file: multipart fields `title`, `categoryId`, `description`, `visible` ('true'
 * shows it; anything else, or nothing, keeps it hidden) and `file`. Answers 303 to the library's admin page, or
 * back to the form with `?error=<LibraryUploadError>` when nothing was added.
 */

const LIST = '/admin/library';
const FORM = '/admin/library/new';

function fieldError(errors: LibraryErrors): LibraryUploadError {
  if (errors.title) return errors.title === 'required' ? 'title_required' : 'title_too_long';
  if (errors.categoryId) return 'category_invalid';
  if (errors.description) return 'description_too_long';
  return 'failed';
}

async function save(form: FormData): Promise<Response> {
  const input = {
    title: text(form, 'title'),
    categoryId: text(form, 'categoryId'),
    description: text(form, 'description'),
  };
  const db = getDb();
  const { id: municipalityId } = await resolveMunicipality(db);
  // Asked before the file is stored, so that a refused form leaves nothing behind.
  const errors = await checkNewItem(db, municipalityId, input);
  if (errors) return back(FORM, fieldError(errors));

  const file = form.get('file');
  if (!(file instanceof File)) return back(FORM, 'empty');
  const stored = await storeUpload(db, municipalityId, file);
  if (!stored.ok) return back(FORM, stored.code);

  const result = await addItem(db, municipalityId, {
    ...input,
    visible: form.get('visible') === 'true',
    fileId: stored.fileId,
  });
  if (!result.ok) return back(FORM, result.reason === 'invalid' ? fieldError(result.errors) : 'failed');
  return saved(LIST);
}

export async function POST(request: Request): Promise<Response> {
  const upload = await readUpload(request);
  if (upload.kind === 'refused') return upload.response;
  if (upload.kind === 'too_large') return back(FORM, 'too_large');
  const { form } = upload;
  if (!form) return back(FORM, 'unreadable');
  return guarded(FORM, () => save(form));
}
