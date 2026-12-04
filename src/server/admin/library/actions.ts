'use server';

import { revalidatePath } from 'next/cache';
import { notFound, redirect } from 'next/navigation';
import { getDb } from '@/db/client';
import { resolveMunicipality } from '../../municipality';
import { flashSaved } from '../../saved-flash';
import { requireAdmin } from '../guard';
import { setItemArchived, setItemVisible, updateItem } from './service';
import type { ItemInput, LibraryErrors, LibraryResult } from './validation';

/**
 * The admin's writes to the library that carry no file; uploads are route handlers under
 * `/admin/library/upload`. Each one checks the session before it reads anything: the page that shows the form
 * does not protect the action. The municipality always comes from the server, and no action takes a file's id.
 */

/** `updateItemAction`. A refused form keeps what was typed. `visible` is '' when the form sent none. */
export type ItemFormState =
  | { status: 'idle' }
  | { status: 'invalid'; errors: LibraryErrors; values: ItemInput & { visible: string } };

const LIST = '/admin/library';

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === 'string' ? value : '';
}

/** 'true' or 'false'; anything else is no choice. */
function flag(formData: FormData, name: string): boolean | undefined {
  const value = text(formData, name);
  return value === 'true' ? true : value === 'false' ? false : undefined;
}

async function scope() {
  const db = getDb();
  const { id } = await resolveMunicipality(db);
  return { db, municipalityId: id };
}

/** On success, to `target` once the public pages show the change; what is no longer there is not found. */
async function done(result: LibraryResult, target: string): Promise<never> {
  if (!result.ok) notFound();
  revalidatePath('/');
  revalidatePath('/library');
  await flashSaved();
  redirect(target);
}

function refused(result: LibraryResult): LibraryErrors | null {
  return !result.ok && result.reason === 'invalid' ? result.errors : null;
}

export async function updateItemAction(_prev: ItemFormState, formData: FormData): Promise<ItemFormState> {
  await requireAdmin();
  const itemId = text(formData, 'itemId');
  const values = {
    title: text(formData, 'title'),
    description: text(formData, 'description'),
    visible: text(formData, 'visible'),
  };
  const visible = flag(formData, 'visible');
  const { db, municipalityId } = await scope();
  const result = await updateItem(db, municipalityId, itemId, { ...values, visible });
  const errors = refused(result);
  return errors ? { status: 'invalid', errors, values } : done(result, LIST);
}

export async function setItemVisibleAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const visible = flag(formData, 'visible');
  if (visible === undefined) return;
  const { db, municipalityId } = await scope();
  await done(await setItemVisible(db, municipalityId, text(formData, 'itemId'), visible), LIST);
}

export async function archiveItemAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const archived = flag(formData, 'archived');
  if (archived === undefined) return;
  const { db, municipalityId } = await scope();
  await done(await setItemArchived(db, municipalityId, text(formData, 'itemId'), archived), LIST);
}
