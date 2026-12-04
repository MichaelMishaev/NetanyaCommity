import { revalidatePath } from 'next/cache';
import { getDb } from '@/db/client';
import { logError } from '@/lib/log';
import {
  refuseProtocolSave,
  saveProtocol,
  type ProtocolInput,
  type ProtocolResult,
} from '@/server/admin/protocols/service';
import { parseShownVersion, type ProtocolUploadError } from '@/server/admin/protocols/validation';
import { databaseErrorInfo, isQueryError } from '@/server/db-error';
import { storeUpload } from '@/server/files/store';
import { readUpload, seeOther } from '@/server/files/upload-request';
import { resolveMunicipality } from '@/server/municipality';
import { withSavedFlash } from '@/server/saved-flash';

/**
 * Saves a meeting's protocol, with or without a file: multipart fields `eventId`, `body`, `visible` (the checkbox:
 * 'true' publishes, anything else or nothing hides), `version` (empty for a new protocol) and `file`. Answers 303
 * back to the meeting's admin page: with
 * `?saved=<stored version>` on success, `?error=<ProtocolUploadError>` when nothing was saved.
 */

const LIST = '/admin/protocols';
const MEETING_PAGE = /^\/admin\/protocols\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The page to go back to when the body, and with it the meeting's id, was not read. */
function pageSentFrom(request: Request): string {
  const referer = request.headers.get('referer');
  const path = referer && URL.canParse(referer) ? new URL(referer).pathname : '';
  return MEETING_PAGE.test(path) ? path : LIST;
}

function text(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === 'string' ? value : '';
}

/** A form with no file chosen sends an empty, nameless one. */
function chosenFile(form: FormData): File | null {
  const value = form.get('file');
  return value instanceof File && (value.name !== '' || value.size > 0) ? value : null;
}

function refused(page: string, result: Exclude<ProtocolResult, { ok: true }>): Response {
  if (result.reason === 'not_found') return new Response(null, { status: 404 });
  if (result.reason !== 'invalid') return seeOther(page, result.reason);
  const code: ProtocolUploadError =
    result.errors.body === 'too_long' ? 'body_too_long' : result.errors.body === 'required' ? 'required' : 'failed';
  return seeOther(page, code);
}

async function save(form: FormData): Promise<Response> {
  const eventId = text(form, 'eventId');
  const page = `${LIST}/${encodeURIComponent(eventId)}`;
  const version = parseShownVersion(text(form, 'version'));
  // An unchecked checkbox is not sent at all: absent means hidden, never "as it was" (D-039).
  const input: ProtocolInput = {
    body: text(form, 'body'),
    visible: form.get('visible') === 'true',
  };
  const file = chosenFile(form);

  const db = getDb();
  const { id: municipalityId } = await resolveMunicipality(db);
  // Asked before the file is stored, so that a refused save leaves nothing behind.
  const refusal = await refuseProtocolSave(db, municipalityId, eventId, input, version, file !== null);
  if (refusal) return refused(page, refusal);

  if (file) {
    const stored = await storeUpload(db, municipalityId, file);
    if (!stored.ok) return seeOther(page, stored.code);
    input.fileId = stored.fileId;
  }
  const result = await saveProtocol(db, municipalityId, eventId, input, version);
  if (!result.ok) return refused(page, result);

  revalidatePath('/');
  revalidatePath('/protocols', 'layout');
  // The proof of success on which the form forgets what was typed.
  return withSavedFlash(seeOther(`${page}?saved=${result.version}`));
}

export async function POST(request: Request): Promise<Response> {
  const upload = await readUpload(request);
  if (upload.kind === 'refused') return upload.response;
  if (upload.kind === 'too_large') return seeOther(pageSentFrom(request), 'too_large' satisfies ProtocolUploadError);
  if (!upload.form) return seeOther(pageSentFrom(request), 'unreadable' satisfies ProtocolUploadError);
  try {
    return await save(upload.form);
  } catch (error) {
    // A query error quotes its parameters, the protocol's text among them: only its code is logged.
    logError(
      'protocols.upload.failed',
      isQueryError(error) ? new Error('database query failed') : error,
      { code: databaseErrorInfo(error)?.code ?? 'unknown' },
    );
    return seeOther(pageSentFrom(request), 'failed' satisfies ProtocolUploadError);
  }
}
