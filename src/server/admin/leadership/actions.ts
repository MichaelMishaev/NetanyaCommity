'use server';

import { revalidatePath } from 'next/cache';
import { notFound, redirect } from 'next/navigation';
import { getDb } from '@/db/client';
import { todayInIsrael } from '@/lib/datetime';
import type { MemberErrors, MemberInput, MemberResult } from '../../contracts';
import { resolveMunicipality } from '../../municipality';
import { requireAdmin } from '../guard';
import { addMember, endMember, moveMember, restoreMember, updateMember } from './service';

/**
 * The admin's writes to the leadership. Each one checks the session before it reads anything: the page that
 * shows the form does not protect the action. The municipality always comes from the server.
 */

export type MemberFormState = { status: 'idle' } | { status: 'invalid'; errors: MemberErrors; values: MemberInput };
export type EndFormState = { status: 'idle' } | { status: 'invalid'; errors: MemberErrors; endDate: string };

const LIST = '/admin/leadership';

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === 'string' ? value : '';
}

async function scope() {
  const db = getDb();
  const { id } = await resolveMunicipality(db);
  return { db, municipalityId: id };
}

/** Back to the list once the home shows the change; a membership that is no longer there is not found. */
function done(result: MemberResult): never {
  if (!result.ok) notFound();
  revalidatePath('/');
  revalidatePath(LIST);
  redirect(LIST);
}

function invalid(result: MemberResult): MemberErrors | null {
  return !result.ok && result.reason === 'invalid' ? result.errors : null;
}

export async function addMemberAction(_prev: MemberFormState, formData: FormData): Promise<MemberFormState> {
  await requireAdmin();
  const values = { fullName: text(formData, 'fullName'), positionTitle: text(formData, 'positionTitle') };
  const { db, municipalityId } = await scope();
  const result = await addMember(db, municipalityId, values);
  const errors = invalid(result);
  return errors ? { status: 'invalid', errors, values } : done(result);
}

export async function updateMemberAction(_prev: MemberFormState, formData: FormData): Promise<MemberFormState> {
  await requireAdmin();
  const values = { fullName: text(formData, 'fullName'), positionTitle: text(formData, 'positionTitle') };
  const { db, municipalityId } = await scope();
  const result = await updateMember(db, municipalityId, text(formData, 'membershipId'), values);
  const errors = invalid(result);
  return errors ? { status: 'invalid', errors, values } : done(result);
}

export async function moveMemberAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const direction = text(formData, 'direction');
  if (direction !== 'up' && direction !== 'down') return;
  const { db, municipalityId } = await scope();
  done(await moveMember(db, municipalityId, text(formData, 'membershipId'), direction));
}

export async function endMemberAction(_prev: EndFormState, formData: FormData): Promise<EndFormState> {
  await requireAdmin();
  const endDate = text(formData, 'endDate');
  const { db, municipalityId } = await scope();
  const result = await endMember(db, municipalityId, text(formData, 'membershipId'), endDate, todayInIsrael(new Date()));
  const errors = invalid(result);
  return errors ? { status: 'invalid', errors, endDate } : done(result);
}

export async function restoreMemberAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const { db, municipalityId } = await scope();
  done(await restoreMember(db, municipalityId, text(formData, 'membershipId')));
}
