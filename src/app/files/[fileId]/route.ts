import { getDb } from '@/db/client';
import { logError } from '@/lib/log';
import { isAdmin } from '@/server/admin/guard';
import { databaseErrorInfo, isQueryError } from '@/server/db-error';
import { findDownload } from '@/server/files/access';
import { getStorage } from '@/server/files/storage';
import { resolveMunicipality } from '@/server/municipality';
import { clientKey, rateLimit } from '@/server/rate-limit';

/**
 * Every download goes through here: the storage has no public address. A file the caller may not have answers
 * exactly as one that does not exist.
 */

/** A visitor's downloads per client in the rate limit's window of 10 minutes. */
const MAX_DOWNLOADS = 60;

type Context = { params: Promise<{ fileId: string }> };

function plain(status: 404 | 429 | 500): Response {
  return new Response(null, { status, headers: { 'Cache-Control': 'no-store' } });
}

/** `attachment`, with the real name in UTF-8 (RFC 6266) and an ASCII stand-in for old clients. */
function attachment(name: string): string {
  const ascii = name.replace(/[^A-Za-z0-9._ -]/g, '_');
  const utf8 = encodeURIComponent(name).replace(/['()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
  return `attachment; filename="${ascii}"; filename*=UTF-8''${utf8}`;
}

/**
 * The file, streamed from the storage; without `withBody` only its headers, and the blob is not opened. The length
 * is the recorded one.
 */
async function serve(fileId: string, admin: boolean, withBody: boolean): Promise<Response> {
  try {
    const db = getDb();
    const { id: municipalityId } = await resolveMunicipality(db);
    const found = await findDownload(db, municipalityId, fileId, admin);
    if (!found) return plain(404);

    let body: ReadableStream<Uint8Array> | null = null;
    if (withBody) {
      body = (await getStorage()?.stream(found.storageKey)) ?? null;
      if (!body) {
        logError('files.download.missing', new Error('no stored content'), { fileId });
        return plain(404);
      }
    }
    return new Response(body, {
      headers: {
        'Content-Type': found.contentType,
        'Content-Length': String(found.size),
        'Content-Disposition': attachment(found.name),
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; sandbox",
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    // A query error quotes its parameters, the requested id among them: only its code is logged.
    logError('files.download.failed', isQueryError(error) ? new Error('database query failed') : error, {
      code: databaseErrorInfo(error)?.code ?? 'unknown',
    });
    return plain(500);
  }
}

export async function GET(request: Request, { params }: Context): Promise<Response> {
  const { fileId } = await params;
  const admin = await isAdmin();
  // Before the database is asked. The admin is not limited.
  if (!admin && !rateLimit(`download:${clientKey(request.headers)}`, Date.now(), MAX_DOWNLOADS)) return plain(429);
  return serve(fileId, admin, true);
}

/** Not a download, so it is not counted. */
export async function HEAD(_request: Request, { params }: Context): Promise<Response> {
  const { fileId } = await params;
  return serve(fileId, await isAdmin(), false);
}
