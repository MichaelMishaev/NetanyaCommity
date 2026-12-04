'use server';

import { revalidatePath } from 'next/cache';
import { notFound, redirect } from 'next/navigation';
import { getDb } from '@/db/client';
import { todayInIsrael } from '@/lib/datetime';
import type { MemberInput, SchoolErrors, SchoolResult } from '../../contracts';
import { resolveMunicipality } from '../../municipality';
import { flashSaved } from '../../saved-flash';
import { requireAdmin } from '../guard';
import { addChair, addSchool, endChair, renameSchool, replaceChair, setSchoolArchived, updateChair } from './service';

/**
 * The admin's writes to schools and chairpersons. Each one checks the session before it reads anything: the
 * page that shows the form does not protect the action. The municipality and today always come from the server.
 */

/** A refused form keeps what was typed. `addSchoolAction` and `renameSchoolAction`. */
export type SchoolNameState =
  | { status: 'idle' }
  | { status: 'invalid'; errors: SchoolErrors; values: { name: string } };
/** `addChairAction` and `updateChairAction`; `occupied` only comes from adding. */
export type ChairFormState =
  | { status: 'idle' }
  | { status: 'invalid'; errors: SchoolErrors; values: MemberInput }
  | { status: 'occupied'; values: MemberInput };
export type ReplaceChairState =
  | { status: 'idle' }
  | { status: 'invalid'; errors: SchoolErrors; values: MemberInput & { date: string } };
export type EndChairState = { status: 'idle' } | { status: 'invalid'; errors: SchoolErrors; values: { date: string } };

const LIST = '/admin/schools';

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === 'string' ? value : '';
}

function chairValues(formData: FormData): MemberInput {
  return { fullName: text(formData, 'fullName'), positionTitle: text(formData, 'positionTitle') };
}

async function scope() {
  const db = getDb();
  const { id } = await resolveMunicipality(db);
  return { db, municipalityId: id };
}

/** On success, to `target` once the home shows the change; a school or term no longer there is not found. */
async function done(result: SchoolResult, target: string): Promise<never> {
  if (!result.ok) notFound();
  revalidatePath('/');
  await flashSaved();
  redirect(target);
}

function invalid(result: SchoolResult): SchoolErrors | null {
  return !result.ok && result.reason === 'invalid' ? result.errors : null;
}

function schoolPage(schoolId: string): string {
  return `${LIST}/${schoolId}`;
}

export async function addSchoolAction(_prev: SchoolNameState, formData: FormData): Promise<SchoolNameState> {
  await requireAdmin();
  const name = text(formData, 'name');
  const { db, municipalityId } = await scope();
  const result = await addSchool(db, municipalityId, name);
  const errors = invalid(result);
  if (errors) return { status: 'invalid', errors, values: { name } };
  return done(result, result.ok ? schoolPage(result.id) : LIST);
}

export async function renameSchoolAction(_prev: SchoolNameState, formData: FormData): Promise<SchoolNameState> {
  await requireAdmin();
  const schoolId = text(formData, 'schoolId');
  const name = text(formData, 'name');
  const { db, municipalityId } = await scope();
  const result = await renameSchool(db, municipalityId, schoolId, name);
  const errors = invalid(result);
  return errors ? { status: 'invalid', errors, values: { name } } : done(result, schoolPage(schoolId));
}

export async function archiveSchoolAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const archived = text(formData, 'archived');
  if (archived !== 'true' && archived !== 'false') return;
  const { db, municipalityId } = await scope();
  await done(await setSchoolArchived(db, municipalityId, text(formData, 'schoolId'), archived === 'true'), LIST);
}

export async function addChairAction(_prev: ChairFormState, formData: FormData): Promise<ChairFormState> {
  await requireAdmin();
  const schoolId = text(formData, 'schoolId');
  const values = chairValues(formData);
  const { db, municipalityId } = await scope();
  const result = await addChair(db, municipalityId, schoolId, values);
  if (!result.ok && result.reason === 'occupied') return { status: 'occupied', values };
  const errors = invalid(result);
  return errors ? { status: 'invalid', errors, values } : done(result, schoolPage(schoolId));
}

export async function updateChairAction(_prev: ChairFormState, formData: FormData): Promise<ChairFormState> {
  await requireAdmin();
  const schoolId = text(formData, 'schoolId');
  const values = chairValues(formData);
  const { db, municipalityId } = await scope();
  const result = await updateChair(db, municipalityId, schoolId, text(formData, 'chairId'), values);
  const errors = invalid(result);
  return errors ? { status: 'invalid', errors, values } : done(result, schoolPage(schoolId));
}

export async function replaceChairAction(_prev: ReplaceChairState, formData: FormData): Promise<ReplaceChairState> {
  await requireAdmin();
  const schoolId = text(formData, 'schoolId');
  const chair = chairValues(formData);
  const date = text(formData, 'date');
  const { db, municipalityId } = await scope();
  const result = await replaceChair(
    db,
    municipalityId,
    schoolId,
    text(formData, 'chairId'),
    chair,
    date,
    todayInIsrael(new Date()),
  );
  const errors = invalid(result);
  return errors ? { status: 'invalid', errors, values: { ...chair, date } } : done(result, schoolPage(schoolId));
}

export async function endChairAction(_prev: EndChairState, formData: FormData): Promise<EndChairState> {
  await requireAdmin();
  const schoolId = text(formData, 'schoolId');
  const date = text(formData, 'date');
  const { db, municipalityId } = await scope();
  const result = await endChair(db, municipalityId, schoolId, text(formData, 'chairId'), date, todayInIsrael(new Date()));
  const errors = invalid(result);
  return errors ? { status: 'invalid', errors, values: { date } } : done(result, schoolPage(schoolId));
}
