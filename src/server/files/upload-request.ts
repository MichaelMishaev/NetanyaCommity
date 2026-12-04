import 'server-only';
import { logError } from '@/lib/log';
import { isAdmin } from '../admin/guard';
import { LIBRARY_LIMITS } from '../contracts';

/**
 * What every upload route does before it looks at a file. Uploads are `POST` route handlers, not server
 * actions. The order matters: the session and the origin are checked before anything of the body is read, and
 * the body is never read past the limit.
 */

/** Room beside the file for the multipart framing and the form's other fields (a protocol's text included). */
const FORM_BYTES = 256 * 1024;
const MAX_BODY = LIBRARY_LIMITS.bytes + FORM_BYTES;

export type UploadRequest =
  | { kind: 'refused'; response: Response }
  | { kind: 'too_large' }
  /** `form` is null when the body is not a readable form. */
  | { kind: 'form'; form: FormData | null };

/** A 303 back to an admin page, `?error=<code>` on a refusal. Relative: the proxy's host is the right one. */
export function seeOther(path: string, error?: string): Response {
  const location = error === undefined ? path : `${path}?error=${encodeURIComponent(error)}`;
  return new Response(null, { status: 303, headers: { Location: location, 'Cache-Control': 'no-store' } });
}

function refusal(status: 401 | 403): Response {
  return new Response(null, { status, headers: { 'Cache-Control': 'no-store' } });
}

/**
 * A browser names the page's origin on a form post. Another host, or the opaque `null`, is refused. A request
 * with none is let through only if the browser does not call it cross-site; the session cookie is `SameSite=Lax`
 * and so is not sent from another site at all.
 */
function foreignOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (origin === null) {
    const site = request.headers.get('sec-fetch-site');
    return site !== null && site !== 'same-origin' && site !== 'none';
  }
  const forwarded = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  const host = forwarded || request.headers.get('host') || new URL(request.url).host;
  try {
    return new URL(origin).host !== host.toLowerCase();
  } catch {
    return true;
  }
}

/** The body, or null once it passes the limit: a missing or false `Content-Length` changes nothing. */
async function readCapped(body: ReadableStream<Uint8Array>): Promise<Uint8Array<ArrayBuffer> | null> {
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    // The rest is left unread. Not `cancel()`: on a form's body stream that ends in an unhandled rejection.
    if (length > MAX_BODY) return null;
    chunks.push(value);
  }
  const bytes = new Uint8Array(length);
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.byteLength;
  }
  return bytes;
}

export async function readUpload(request: Request): Promise<UploadRequest> {
  if (!(await isAdmin())) return { kind: 'refused', response: refusal(401) };
  if (foreignOrigin(request)) return { kind: 'refused', response: refusal(403) };
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY) return { kind: 'too_large' };

  const contentType = request.headers.get('content-type') ?? '';
  if (!request.body || !contentType.toLowerCase().startsWith('multipart/form-data')) {
    return { kind: 'form', form: null };
  }
  try {
    const bytes = await readCapped(request.body);
    if (!bytes) return { kind: 'too_large' };
    const form = await new Response(bytes, { headers: { 'Content-Type': contentType } }).formData();
    return { kind: 'form', form };
  } catch (error) {
    logError('upload_unreadable', error);
    return { kind: 'form', form: null };
  }
}
