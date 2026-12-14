'use server';

import { revalidatePath } from 'next/cache';
import { notFound, redirect } from 'next/navigation';
import { getDb } from '@/db/client';
import { todayInIsrael } from '@/lib/datetime';
import { admin } from '@/locales/he/admin';
import { SCHOOL_CHAIR_BATCH_LIMIT, type MemberInput, type SchoolChairBatchResult, type SchoolChairEntry, type SchoolErrors, type SchoolResult } from '../../contracts';
import { SCHOOL_NAME_BATCH_LIMIT, type SchoolBatchEntry, type SchoolNameBatchResult } from '../../contracts';
import { resolveMunicipality } from '../../municipality';
import { flashSaved } from '../../saved-flash';
import { requireAdmin } from '../guard';
import { addChair, addSchool, addSchoolChairs, addSchools, endChair, renameSchool, replaceChair, setSchoolArchived, updateChair } from './service';

/**
 * The admin's writes to schools and chairpersons. Each one checks the session before it reads anything: the
 * page that shows the form does not protect the action. The municipality and today always come from the server.
 */

/** A refused form keeps what was typed. `addSchoolAction` and `renameSchoolAction`. */
export type SchoolNameState =
  | { status: 'idle' }
  | { status: 'invalid'; errors: SchoolErrors; values: { name: string } };
export type SchoolNameBatchState = { status: 'idle' } | {
  status: 'invalid';
  result: Extract<SchoolNameBatchResult, { ok: false }>;
  value?: string;
  values?: SchoolBatchEntry[];
};
/** `addChairAction` and `updateChairAction`; `occupied` only comes from adding. */
export type ChairFormState =
  | { status: 'idle' }
  | { status: 'invalid'; errors: SchoolErrors; values: MemberInput }
  | { status: 'occupied'; values: MemberInput };
export type ReplaceChairState =
  | { status: 'idle' }
  | { status: 'invalid'; errors: SchoolErrors; values: MemberInput & { date: string } };
export type EndChairState = { status: 'idle' } | { status: 'invalid'; errors: SchoolErrors; values: { date: string } };
export type SchoolChairBatchState = { status: 'idle' } | {
  status: 'invalid';
  result: Extract<SchoolChairBatchResult, { ok: false }> | { ok: false; reason: 'malformed' };
  values?: SchoolChairEntry[];
};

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
  return saved(target);
}

async function saved(target: string): Promise<never> {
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
  return done(result, '/admin');
}

export async function addSchoolsAction(_prev: SchoolNameBatchState, formData: FormData): Promise<SchoolNameBatchState> {
  await requireAdmin();
  const names = formData.getAll('name');
  const representatives = formData.getAll('fullName');
  const roles = formData.getAll('positionTitle');
  if (Math.max(names.length, representatives.length, roles.length) > SCHOOL_NAME_BATCH_LIMIT) {
    return { status: 'invalid', result: { ok: false, reason: 'too_many' } };
  }
  if (names.length !== representatives.length || names.length !== roles.length ||
      [...names, ...representatives, ...roles].some((value) => typeof value !== 'string')) {
    return { status: 'invalid', result: { ok: false, reason: 'malformed' } };
  }
  const { db, municipalityId } = await scope();
  // A previously loaded names-only form can still submit school names without representatives.
  if (names.length === 0 && formData.has('schoolNames')) {
    const value = text(formData, 'schoolNames');
    const result = await addSchools(db, municipalityId, value.split(/\r\n|\r|\n/));
    return result.ok ? saved('/admin') : { status: 'invalid', result, value };
  }
  const values = names.map((name, index) => ({ name: String(name), fullName: String(representatives[index]), positionTitle: String(roles[index]) }));
  const result = await addSchools(db, municipalityId, values, text(formData, 'academicYearId'));
  return result.ok ? saved('/admin') : { status: 'invalid', result, values };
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
  return errors ? { status: 'invalid', errors, values } : done(result, '/admin');
}

export async function addSchoolChairsAction(_prev: SchoolChairBatchState, formData: FormData): Promise<SchoolChairBatchState> {
  await requireAdmin();
  const schoolIds = formData.getAll('schoolId');
  const names = formData.getAll('fullName');
  const positions = formData.getAll('positionTitle');
  if (Math.max(schoolIds.length, names.length, positions.length) > SCHOOL_CHAIR_BATCH_LIMIT) {
    return { status: 'invalid', result: { ok: false, reason: 'too_many' } };
  }
  if (schoolIds.length !== names.length || schoolIds.length !== positions.length ||
      [...schoolIds, ...names, ...positions].some((value) => typeof value !== 'string')) {
    return { status: 'invalid', result: { ok: false, reason: 'malformed' } };
  }

  const values = schoolIds.map((schoolId, index) => ({
    schoolId: typeof schoolId === 'string' ? schoolId : '',
    fullName: typeof names[index] === 'string' ? names[index] : '',
    positionTitle: typeof positions[index] === 'string' ? positions[index] : '',
  }));
  const rows = values.map((row, index) => ({ ...row, index })).filter((row) => row.schoolId || row.fullName.trim() || (
    row.positionTitle.trim() && row.positionTitle.trim() !== admin.schools.defaultPosition
  ));

  const { db, municipalityId } = await scope();
  const result = await addSchoolChairs(db, municipalityId, text(formData, 'academicYearId'), rows);
  if (result.ok) return saved('/admin');
  if (result.reason !== 'invalid') return { status: 'invalid', result, values };

  return {
    status: 'invalid',
    values,
    result: {
      ...result,
      errors: Object.fromEntries(rows.flatMap(({ index }, batchIndex) => {
        const error = result.errors[batchIndex];
        return error ? [[index, error]] : [];
      })),
    },
  };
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
