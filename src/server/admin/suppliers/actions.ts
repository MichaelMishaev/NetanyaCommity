'use server';

import { revalidatePath } from 'next/cache';
import { notFound, redirect, unstable_rethrow } from 'next/navigation';
import { z } from 'zod';
import { getDb } from '@/db/client';
import { resolveMunicipality } from '@/server/municipality';
import { logSaveFailure } from '@/server/suppliers/save';
import { requireAdmin } from '../guard';
import { moderateSupplier, moderationInput } from './moderation';

export async function moderateSupplierAction(form: FormData): Promise<void> {
  await requireAdmin();

  const id = z.uuid().safeParse(form.get('id'));
  if (!id.success) notFound();
  const target = `/admin/suppliers/${id.data}`;
  const fields = Object.fromEntries(form);
  if (fields.replacement === '') delete fields.replacement;
  const input = moderationInput.safeParse(fields);
  if (!input.success) redirect(`${target}?moderation=invalid`);

  let result;
  try {
    const db = getDb();
    const { id: municipalityId } = await resolveMunicipality(db);
    result = await moderateSupplier(db, municipalityId, input.data);
  } catch (error) {
    unstable_rethrow(error);
    logSaveFailure(error);
  }
  if (!result) redirect(`${target}?moderation=failed`);
  if (!result.ok) {
    if (result.reason === 'not_found') notFound();
    redirect(`${target}?moderation=${result.reason}`);
  }

  revalidatePath('/suppliers');
  revalidatePath(`/suppliers/${id.data}`);
  revalidatePath(`/suppliers/${id.data}/edit`);
  revalidatePath('/admin/suppliers');
  revalidatePath(target);
  redirect(`${target}?moderation=saved`);
}
