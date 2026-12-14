import { randomUUID } from 'node:crypto';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import type { Db } from '@/db/client';
import { committee, membership, person, school } from '@/db/schema';
import { nameKey } from '@/lib/name-key';
import type { AdminMember, AdminSchool, MemberInput, SchoolErrors, SchoolResult } from '../../contracts';
import { SCHOOL_CHAIR_BATCH_LIMIT, type SchoolChairBatchResult, type SchoolChairEntry, type SchoolChairRowError } from '../../contracts';
import { SCHOOL_NAME_BATCH_LIMIT, type SchoolBatchEntry, type SchoolNameBatchResult, type SchoolErrorCode } from '../../contracts';
import { admin } from '@/locales/he/admin';
import { clean } from '../../suppliers/validation';
import {
  chairEndFloor,
  currentYear,
  lockMunicipality,
  renamePerson,
  writeAudit,
  writeAudits,
  type AuditValues,
  type Tx,
} from '../changes';
import { parseEndDate, parseMemberInput } from '../leadership/validation';
import { parseSchoolName } from './validation';

/**
 * The municipality's schools and each one's parents-committee chairperson for the current academic year
 * (docs/admin.md §4.5). Everything is scoped to the municipality, and chairpersons to that year: any other id
 * is "not found". Nothing is deleted. Each change and its audit row are written in one transaction, and
 * changes in one municipality run one at a time. Callers check the session first.
 */

export { getEndDateFloor } from '../changes';

type SchoolRow = { id: string; name: string; status: 'active' | 'archived' };
type ChairRow = AdminMember & { schoolId: string | null; personId: string; status: 'active' | 'former'; sortOrder: number };

const NOT_FOUND = { ok: false, reason: 'not_found' } as const;
const OCCUPIED = { ok: false, reason: 'occupied' } as const;
const DUPLICATE = { ok: false, reason: 'invalid', errors: { name: 'duplicate' } } as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The municipality's schools in Hebrew order, or the one named. */
async function schoolRows(db: Db | Tx, municipalityId: string, schoolId?: string): Promise<SchoolRow[]> {
  // Ids come from URLs and forms; a malformed one names no school (and must not reach Postgres as a uuid).
  if (schoolId !== undefined && !UUID.test(schoolId)) return [];
  return db
    .select({ id: school.id, name: school.name, status: school.status })
    .from(school)
    .where(and(eq(school.municipalityId, municipalityId), schoolId === undefined ? undefined : eq(school.id, schoolId)))
    .orderBy(sql`${school.name} COLLATE "he-IL-x-icu"`, asc(school.id));
}

/** The memberships, active and former, of the school committees of one year: all of them, or one school's. */
function chairRows(db: Db | Tx, municipalityId: string, yearId: string, schoolId?: string): Promise<ChairRow[]> {
  return db
    .select({
      id: membership.id,
      schoolId: committee.schoolId,
      personId: membership.personId,
      fullName: person.fullName,
      positionTitle: membership.positionTitle,
      status: membership.status,
      sortOrder: membership.sortOrder,
      effectiveFrom: membership.effectiveFrom,
      effectiveTo: membership.effectiveTo,
    })
    .from(membership)
    .innerJoin(committee, eq(committee.id, membership.committeeId))
    .innerJoin(person, eq(person.id, membership.personId))
    .where(
      and(
        eq(committee.municipalityId, municipalityId),
        eq(committee.scope, 'school'),
        eq(committee.academicYearId, yearId),
        schoolId === undefined ? undefined : eq(committee.schoolId, schoolId),
        eq(person.municipalityId, municipalityId),
      ),
    )
    .orderBy(asc(membership.sortOrder), asc(membership.id));
}

function toAdminMember({ id, fullName, positionTitle, effectiveFrom, effectiveTo }: ChairRow): AdminMember {
  return { id, fullName, positionTitle, effectiveFrom, effectiveTo };
}

function toAdminSchool({ id, name, status }: SchoolRow, rows: ChairRow[]): AdminSchool {
  const chair = rows.find((row) => row.status === 'active');
  return {
    id,
    name,
    archived: status === 'archived',
    chair: chair ? toAdminMember(chair) : null,
    // Newest end first; an unknown end date last.
    formerChairs: rows
      .filter((row) => row.status === 'former')
      .sort((a, b) => (b.effectiveTo ?? '').localeCompare(a.effectiveTo ?? ''))
      .map(toAdminMember),
  };
}

export async function listAdminSchools(
  db: Db,
  municipalityId: string,
): Promise<{ hasCurrentYear: boolean; active: AdminSchool[]; archived: AdminSchool[] }> {
  const year = await currentYear(db, municipalityId);
  const rows = year ? await chairRows(db, municipalityId, year.id) : [];
  const bySchool = Map.groupBy(rows, (row) => row.schoolId);
  const all = (await schoolRows(db, municipalityId)).map((row) => toAdminSchool(row, bySchool.get(row.id) ?? []));
  return {
    hasCurrentYear: year !== null,
    active: all.filter((entry) => !entry.archived),
    archived: all.filter((entry) => entry.archived),
  };
}

export async function getAdminSchool(db: Db, municipalityId: string, schoolId: string): Promise<AdminSchool | null> {
  const [found] = await schoolRows(db, municipalityId, schoolId);
  if (!found) return null;
  const year = await currentYear(db, municipalityId);
  return toAdminSchool(found, year ? await chairRows(db, municipalityId, year.id, found.id) : []);
}

/** Runs one change, alone in its municipality. */
function change<T>(db: Db, municipalityId: string, run: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await lockMunicipality(tx, municipalityId);
    return run(tx);
  });
}

function auditSchool(
  tx: Tx,
  municipalityId: string,
  action: 'rename' | 'archive' | 'restore',
  targetId: string,
  before: AuditValues | null,
  after: AuditValues,
): Promise<void> {
  return writeAudit(tx, { municipalityId, action: `school.${action}`, targetType: 'school', targetId, before, after });
}

function auditChair(
  tx: Tx,
  municipalityId: string,
  action: 'update' | 'end',
  targetId: string,
  before: AuditValues | null,
  after: AuditValues,
): Promise<void> {
  return writeAudit(tx, { municipalityId, action: `membership.${action}`, targetType: 'membership', targetId, before, after });
}

/** Whether a school other than `exceptId`, archived or not, has this name after normalization. */
async function nameTaken(tx: Tx, municipalityId: string, key: string, exceptId?: string): Promise<boolean> {
  const [found] = await tx
    .select({ id: school.id })
    .from(school)
    .where(and(eq(school.municipalityId, municipalityId), eq(school.nameKey, key)));
  return found !== undefined && found.id !== exceptId;
}

export async function addSchool(db: Db, municipalityId: string, value: string): Promise<SchoolResult> {
  const parsed = parseSchoolName(value);
  if (!parsed.ok) return { ok: false, reason: 'invalid', errors: parsed.errors };
  const { name } = parsed;
  const key = nameKey(name);

  return change(db, municipalityId, async (tx) => {
    if (await nameTaken(tx, municipalityId, key)) return DUPLICATE;
    const id = randomUUID();
    await insertSchools(tx, municipalityId, [{ id, name, nameKey: key }]);
    return { ok: true, id, changed: true };
  });
}

async function insertSchools(
  tx: Tx,
  municipalityId: string,
  rows: { id: string; name: string; nameKey: string }[],
): Promise<void> {
  await tx.insert(school).values(rows.map(({ id, name, nameKey }) => ({ id, municipalityId, name, nameKey })));
  await writeAudits(tx, rows.map(({ id, name }) => ({
    municipalityId, action: 'school.add', targetType: 'school', targetId: id, before: null, after: { name },
  })));
}

/** F01–F03: create schools and any initial representatives in one municipality transaction. */
export async function addSchools(
  db: Db,
  municipalityId: string,
  lines: (string | SchoolBatchEntry)[],
  expectedYearId?: string,
): Promise<SchoolNameBatchResult> {
  const entries = lines.map((value, index) => {
    const row = typeof value === 'string' ? { name: value, fullName: '', positionTitle: '' } : value;
    return { name: clean(row.name).trim(), fullName: clean(row.fullName).trim(), positionTitle: clean(row.positionTitle).trim(), line: index + 1 };
  }).filter(({ name, fullName, positionTitle }) => name || fullName || positionTitle);
  if (entries.length === 0) return { ok: false, reason: 'empty' };
  if (entries.length > SCHOOL_NAME_BATCH_LIMIT) return { ok: false, reason: 'too_many' };

  const errors: { line: number; code: SchoolErrorCode; field?: keyof MemberInput }[] = [];
  const schools = new Map<string, { name: string; line: number; representative?: MemberInput }>();
  for (const { name, fullName, positionTitle, line } of entries) {
    const parsed = parseSchoolName(name);
    if (!parsed.ok) {
      errors.push({ line, code: parsed.errors.name ?? 'required' });
      continue;
    }
    const key = nameKey(parsed.name);
    if (schools.has(key)) {
      errors.push({ line, code: 'duplicate' });
      continue;
    }
    const entry: { name: string; line: number; representative?: MemberInput } = { name: parsed.name, line };
    schools.set(key, entry);
    if (fullName || positionTitle) {
      const representative = parseMemberInput({ fullName, positionTitle: positionTitle || admin.schools.defaultPosition });
      if (representative.ok) entry.representative = representative.fields;
      else for (const field of ['fullName', 'positionTitle'] as const) {
        const code = representative.errors[field];
        if (code) errors.push({ line, field, code });
      }
    }
  }
  if (errors.length > 0) return { ok: false, reason: 'invalid', errors };

  return change(db, municipalityId, async (tx) => {
    const hasRepresentatives = [...schools.values()].some((entry) => entry.representative !== undefined);
    const year = hasRepresentatives ? await currentYear(tx, municipalityId) : null;
    if (hasRepresentatives && (!year || year.id !== expectedYearId)) return { ok: false, reason: 'stale_year' };
    const existing = await tx.select({ key: school.nameKey }).from(school)
      .where(and(eq(school.municipalityId, municipalityId), inArray(school.nameKey, [...schools.keys()])));
    for (const { key } of existing) {
      const entry = schools.get(key);
      if (entry) errors.push({ line: entry.line, code: 'duplicate' });
    }
    if (errors.length > 0) return { ok: false, reason: 'invalid', errors: errors.sort((a, b) => a.line - b.line) };

    const newSchools = [...schools].map(([nameKey, entry]) => ({ ...entry, id: randomUUID(), nameKey }));
    await insertSchools(tx, municipalityId, newSchools);
    if (year) {
      const assignments = newSchools.flatMap(({ id, name, representative }) =>
        representative ? [{ school: { id, name }, fields: representative }] : []);
      await assignSchoolChairs(tx, municipalityId, year.id, assignments);
    }
    return { ok: true };
  });
}

export async function renameSchool(db: Db, municipalityId: string, schoolId: string, value: string): Promise<SchoolResult> {
  const parsed = parseSchoolName(value);
  if (!parsed.ok) return { ok: false, reason: 'invalid', errors: parsed.errors };
  const { name } = parsed;
  const key = nameKey(name);

  return change(db, municipalityId, async (tx) => {
    const [found] = await schoolRows(tx, municipalityId, schoolId);
    if (!found) return NOT_FOUND;
    if (found.name === name) return { ok: true, id: found.id, changed: false };
    if (await nameTaken(tx, municipalityId, key, found.id)) return DUPLICATE;
    await tx.update(school).set({ name, nameKey: key }).where(eq(school.id, found.id));
    await auditSchool(tx, municipalityId, 'rename', found.id, { name: found.name }, { name });
    return { ok: true, id: found.id, changed: true };
  });
}

export async function setSchoolArchived(
  db: Db,
  municipalityId: string,
  schoolId: string,
  archived: boolean,
): Promise<SchoolResult> {
  const status = archived ? 'archived' : 'active';
  return change(db, municipalityId, async (tx) => {
    const [found] = await schoolRows(tx, municipalityId, schoolId);
    if (!found) return NOT_FOUND;
    if (found.status === status) return { ok: true, id: found.id, changed: false };
    await tx.update(school).set({ status }).where(eq(school.id, found.id));
    await auditSchool(tx, municipalityId, archived ? 'archive' : 'restore', found.id, { status: found.status }, { status });
    return { ok: true, id: found.id, changed: true };
  });
}

type ChairContext = { school: SchoolRow; year: { id: string; startsOn: string }; rows: ChairRow[] };

/**
 * Runs one chairperson change. `not_found` for a school that is not the municipality's or is archived, and when
 * there is no current year.
 */
function changeChair(
  db: Db,
  municipalityId: string,
  schoolId: string,
  run: (tx: Tx, context: ChairContext) => Promise<SchoolResult>,
): Promise<SchoolResult> {
  return change(db, municipalityId, async (tx) => {
    const [found] = await schoolRows(tx, municipalityId, schoolId);
    if (!found || found.status !== 'active') return NOT_FOUND;
    const year = await currentYear(tx, municipalityId);
    if (!year) return NOT_FOUND;
    return run(tx, { school: found, year, rows: await chairRows(tx, municipalityId, year.id, found.id) });
  });
}

/** The school's committee of the year, created when it has none yet. Its name is the school's: nothing shows it. */
async function committeeFor(tx: Tx, municipalityId: string, { school: found, year }: Pick<ChairContext, 'school' | 'year'>): Promise<string> {
  const [existing] = await tx
    .select({ id: committee.id })
    .from(committee)
    .where(and(eq(committee.schoolId, found.id), eq(committee.academicYearId, year.id)));
  if (existing) return existing.id;
  const [created] = await tx
    .insert(committee)
    .values({ municipalityId, academicYearId: year.id, schoolId: found.id, scope: 'school', name: found.name })
    .returning({ id: committee.id });
  if (!created) throw new Error('committee insert returned no row');
  return created.id;
}

type NewChair = {
  id: string;
  schoolId: string;
  committeeId: string;
  fields: MemberInput;
  effectiveFrom: string | null;
};

async function insertChairs(tx: Tx, municipalityId: string, chairs: NewChair[]): Promise<void> {
  // Generate keys before the inserts so related rows don't depend on the order returned by the database.
  const rows = chairs.map((chair) => ({ ...chair, personId: randomUUID() }));
  await tx.insert(person).values(rows.map(({ personId, fields }) => ({ id: personId, municipalityId, fullName: fields.fullName })));
  await tx.insert(membership).values(rows.map(({ id, committeeId, personId, fields, effectiveFrom }) => ({
    id, committeeId, personId, positionTitle: fields.positionTitle, effectiveFrom, status: 'active' as const,
  })));
  await writeAudits(tx, rows.map(({ id, schoolId, fields, personId, effectiveFrom }) => ({
    municipalityId,
    action: 'membership.add',
    targetType: 'membership',
    targetId: id,
    before: null,
    after: { schoolId, ...fields, personId, ...(effectiveFrom !== null && { effectiveFrom }) },
  })));
}

/** A new person and their active membership in the committee, with its audit row. Returns the membership's id. */
async function insertChair(
  tx: Tx,
  municipalityId: string,
  schoolId: string,
  committeeId: string,
  fields: MemberInput,
  effectiveFrom: string | null,
): Promise<string> {
  const id = randomUUID();
  await insertChairs(tx, municipalityId, [{ id, schoolId, committeeId, fields, effectiveFrom }]);
  return id;
}

type ChairAssignment = { school: Pick<SchoolRow, 'id' | 'name'>; fields: MemberInput };

/** Reuses current-year committees with history and inserts missing committees in one statement. */
async function assignSchoolChairs(
  tx: Tx,
  municipalityId: string,
  yearId: string,
  assignments: ChairAssignment[],
): Promise<void> {
  const existing = await tx.select({ id: committee.id, schoolId: committee.schoolId }).from(committee).where(and(
    eq(committee.municipalityId, municipalityId),
    eq(committee.academicYearId, yearId),
    eq(committee.scope, 'school'),
    inArray(committee.schoolId, assignments.map(({ school }) => school.id)),
  ));
  const committeeBySchool = new Map(existing.map(({ schoolId, id }) => [schoolId, id]));
  const missing = assignments.filter(({ school }) => !committeeBySchool.has(school.id)).map(({ school }) => ({
    id: randomUUID(), municipalityId, academicYearId: yearId, schoolId: school.id, scope: 'school' as const, name: school.name,
  }));
  if (missing.length > 0) await tx.insert(committee).values(missing);
  for (const { schoolId, id } of missing) committeeBySchool.set(schoolId, id);

  const chairs = assignments.map(({ school, fields }) => {
    const committeeId = committeeBySchool.get(school.id);
    if (!committeeId) throw new Error('committee is missing for the school');
    return { id: randomUUID(), schoolId: school.id, committeeId, fields, effectiveFrom: null };
  });
  await insertChairs(tx, municipalityId, chairs);
}

export async function addChair(db: Db, municipalityId: string, schoolId: string, input: MemberInput): Promise<SchoolResult> {
  const parsed = parseMemberInput(input);
  if (!parsed.ok) return { ok: false, reason: 'invalid', errors: invalidFields(parsed) };

  return changeChair(db, municipalityId, schoolId, async (tx, context) => {
    if (context.rows.some((row) => row.status === 'active')) return OCCUPIED;
    const committeeId = await committeeFor(tx, municipalityId, context);
    // The start is not asked for, so it stays unknown.
    const id = await insertChair(tx, municipalityId, context.school.id, committeeId, parsed.fields, null);
    return { ok: true, id, changed: true };
  });
}

/** F01–F03. Validate and assign the entire batch under the same lock as the individual chair actions. */
export async function addSchoolChairs(
  db: Db,
  municipalityId: string,
  academicYearId: string,
  input: SchoolChairEntry[],
): Promise<SchoolChairBatchResult> {
  if (input.length === 0) return { ok: false, reason: 'empty' };
  if (input.length > SCHOOL_CHAIR_BATCH_LIMIT) return { ok: false, reason: 'too_many' };

  return db.transaction(async (tx) => {
    await lockMunicipality(tx, municipalityId);
    const year = await currentYear(tx, municipalityId);
    if (!year || year.id !== academicYearId) return { ok: false, reason: 'stale_year' };

    const schools = new Map((await schoolRows(tx, municipalityId)).filter((row) => row.status === 'active').map((row) => [row.id, row]));
    const occupied = new Set((await chairRows(tx, municipalityId, year.id)).filter((row) => row.status === 'active').map((row) => row.schoolId));
    const seen = new Set<string>();
    const errors: Record<number, SchoolChairRowError> = {};
    const assignments: ChairAssignment[] = [];

    for (const [index, entry] of input.entries()) {
      const found = schools.get(entry.schoolId);
      const parsed = parseMemberInput(entry);
      if (!entry.schoolId) errors[index] = 'school_required';
      else if (!found) errors[index] = 'school_unavailable';
      else if (seen.has(found.id)) errors[index] = 'duplicate_school';
      else if (occupied.has(found.id)) errors[index] = 'occupied';
      else if (!parsed.ok) {
        const { fullName, positionTitle } = parsed.errors;
        errors[index] = fullName === 'required' ? 'name_required' : fullName === 'too_long' ? 'name_too_long'
          : positionTitle === 'required' ? 'position_required' : 'position_too_long';
      } else assignments.push({ school: found, fields: parsed.fields });
      seen.add(entry.schoolId);
    }

    if (Object.keys(errors).length > 0) return { ok: false, reason: 'invalid', errors };
    await assignSchoolChairs(tx, municipalityId, year.id, assignments);
    return { ok: true };
  });
}

export async function updateChair(
  db: Db,
  municipalityId: string,
  schoolId: string,
  chairId: string,
  input: MemberInput,
): Promise<SchoolResult> {
  const parsed = parseMemberInput(input);
  if (!parsed.ok) return { ok: false, reason: 'invalid', errors: invalidFields(parsed) };
  const { fullName, positionTitle } = parsed.fields;

  return changeChair(db, municipalityId, schoolId, async (tx, { school: found, rows }) => {
    // Matched in memory, so a malformed id never reaches the database.
    const row = rows.find((candidate) => candidate.id === chairId && candidate.status === 'active');
    if (!row) return NOT_FOUND;
    if (row.fullName === fullName && row.positionTitle === positionTitle) return { ok: true, id: row.id, changed: false };

    const personId =
      row.fullName === fullName
        ? row.personId
        : await renamePerson(tx, municipalityId, { membershipId: row.id, personId: row.personId }, fullName);
    await tx.update(membership).set({ personId, positionTitle }).where(eq(membership.id, row.id));
    const moved = personId !== row.personId;
    await auditChair(
      tx,
      municipalityId,
      'update',
      row.id,
      { fullName: row.fullName, positionTitle: row.positionTitle, ...(moved && { personId: row.personId }) },
      { schoolId: found.id, fullName, positionTitle, ...(moved && { personId }) },
    );
    return { ok: true, id: row.id, changed: true };
  });
}

/** The name and position errors of a refused chairperson input, if any. */
function invalidFields(parsed: ReturnType<typeof parseMemberInput>): SchoolErrors {
  if (parsed.ok) return {};
  const { fullName, positionTitle } = parsed.errors;
  return { ...(fullName && { fullName }), ...(positionTitle && { positionTitle }) };
}

/** Ends an active term on a date already checked, with its audit row. */
async function endTerm(tx: Tx, municipalityId: string, schoolId: string, row: ChairRow, date: string): Promise<void> {
  await tx.update(membership).set({ status: 'former', effectiveTo: date }).where(eq(membership.id, row.id));
  await auditChair(
    tx,
    municipalityId,
    'end',
    row.id,
    { status: row.status, effectiveTo: row.effectiveTo },
    { schoolId, status: 'former', effectiveTo: date },
  );
}

export async function replaceChair(
  db: Db,
  municipalityId: string,
  schoolId: string,
  chairId: string,
  input: MemberInput,
  date: string,
  today: string,
): Promise<SchoolResult> {
  const parsed = parseMemberInput(input);

  return changeChair(db, municipalityId, schoolId, async (tx, { school: found, year, rows }) => {
    const row = rows.find((candidate) => candidate.id === chairId);
    if (!row) return NOT_FOUND;
    // Already replaced or ended: a double submit creates nothing.
    if (row.status === 'former') return { ok: true, id: row.id, changed: false };
    const ending = parseEndDate(date, today, chairEndFloor(row.effectiveFrom, year.startsOn, today, formerEnds(rows)));
    if (!parsed.ok || !ending.ok) {
      return {
        ok: false,
        reason: 'invalid',
        errors: { ...invalidFields(parsed), ...(!ending.ok && { date: ending.code }) },
      };
    }

    await endTerm(tx, municipalityId, found.id, row, ending.date);
    const committeeId = await committeeFor(tx, municipalityId, { school: found, year });
    const id = await insertChair(tx, municipalityId, found.id, committeeId, parsed.fields, ending.date);
    return { ok: true, id, changed: true };
  });
}

/** When the school's former chairpersons of this year ended. */
function formerEnds(rows: readonly { status: string; effectiveTo: string | null }[]): (string | null)[] {
  return rows.filter((row) => row.status === 'former').map((row) => row.effectiveTo);
}

export async function endChair(
  db: Db,
  municipalityId: string,
  schoolId: string,
  chairId: string,
  date: string,
  today: string,
): Promise<SchoolResult> {
  return changeChair(db, municipalityId, schoolId, async (tx, { school: found, year, rows }) => {
    const row = rows.find((candidate) => candidate.id === chairId);
    if (!row) return NOT_FOUND;
    if (row.status === 'former') return { ok: true, id: row.id, changed: false };
    const ending = parseEndDate(date, today, chairEndFloor(row.effectiveFrom, year.startsOn, today, formerEnds(rows)));
    if (!ending.ok) return { ok: false, reason: 'invalid', errors: { date: ending.code } };

    await endTerm(tx, municipalityId, found.id, row, ending.date);
    return { ok: true, id: row.id, changed: true };
  });
}
