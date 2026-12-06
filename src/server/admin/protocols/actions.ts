'use server';

import { revalidatePath } from 'next/cache';
import { notFound, redirect } from 'next/navigation';
import { getDb } from '@/db/client';
import { logError } from '@/lib/log';
import { databaseErrorInfo, isQueryError } from '../../db-error';
import { resolveMunicipality } from '../../municipality';
import { flashSaved } from '../../saved-flash';
import { requireAdmin } from '../guard';
import { setProtocolArchived } from './service';
import { parseShownVersion, type ProtocolUploadError } from './validation';

/**
 * The admin's writes that carry no file; saving a protocol is the upload route's
 * (`src/app/admin/protocols/upload`). Each one checks the session before it reads anything, and the municipality
 * always comes from the server.
 */

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === 'string' ? value : '';
}

async function scope() {
  const db = getDb();
  const { id } = await resolveMunicipality(db);
  return { db, municipalityId: id };
}

function revalidate(): void {
  revalidatePath('/');
  revalidatePath('/protocols', 'layout');
}

/**
 * Fields `id` (the protocol's), `archived` ('true' or 'false') and `version`, the version the page showed. Goes back to the
 * meeting's page, with `?error=conflict` when that version is stale and `?error=failed` when the write failed.
 */
export async function setProtocolArchivedAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const archived = text(formData, 'archived');
  if (archived !== 'true' && archived !== 'false') return;
  const protocolId = text(formData, 'id');
  // A form without a version was showing none, which no stored protocol matches.
  const version = parseShownVersion(text(formData, 'version')) ?? 0;
  const page = `/admin/protocols/${encodeURIComponent(protocolId)}`;
  const { db, municipalityId } = await scope();
  let result;
  try {
    result = await setProtocolArchived(db, municipalityId, protocolId, archived === 'true', version);
  } catch (error) {
    // A query error quotes its parameters, the protocol's text among them: only its code is logged.
    logError(
      'protocols.archive.failed',
      isQueryError(error) ? new Error('database query failed') : error,
      { code: databaseErrorInfo(error)?.code ?? 'unknown' },
    );
    redirect(`${page}?error=${'failed' satisfies ProtocolUploadError}`);
  }
  if (!result.ok) {
    if (result.reason !== 'conflict') notFound();
    redirect(`${page}?error=${result.reason}`);
  }
  revalidate();
  await flashSaved();
  redirect(page);
}
