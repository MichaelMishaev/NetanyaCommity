import { and, asc, eq, sql } from 'drizzle-orm';
import type { Db } from '@/db/client';
import { committee, membership, person, school } from '@/db/schema';
import { nameKey } from '@/lib/name-key';
import type { AdminMember, AdminSchool, MemberInput, SchoolErrors, SchoolResult } from '../../contracts';
import {
  chairEndFloor,
  currentYear,
  insertPerson,
  lockMunicipality,
  renamePerson,
  writeAudit,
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
function change(db: Db, municipalityId: string, run: (tx: Tx) => Promise<SchoolResult>): Promise<SchoolResult> {
  return db.transaction(async (tx) => {
    await lockMunicipality(tx, municipalityId);
    return run(tx);
  });
}

function auditSchool(
  tx: Tx,
  municipalityId: string,
  action: 'add' | 'rename' | 'archive' | 'restore',
  targetId: string,
  before: AuditValues | null,
  after: AuditValues,
): Promise<void> {
  return writeAudit(tx, { municipalityId, action: `school.${action}`, targetType: 'school', targetId, before, after });
}

function auditChair(
  tx: Tx,
  municipalityId: string,
  action: 'add' | 'update' | 'end',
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
    const [created] = await tx.insert(school).values({ municipalityId, name, nameKey: key }).returning({ id: school.id });
    if (!created) throw new Error('school insert returned no row');
    await auditSchool(tx, municipalityId, 'add', created.id, null, { name });
    return { ok: true, id: created.id, changed: true };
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
async function committeeFor(tx: Tx, municipalityId: string, { school: found, year }: ChairContext): Promise<string> {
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

/** A new person and their active membership in the committee, with its audit row. Returns the membership's id. */
async function insertChair(
  tx: Tx,
  municipalityId: string,
  schoolId: string,
  committeeId: string,
  { fullName, positionTitle }: MemberInput,
  effectiveFrom: string | null,
): Promise<string> {
  const personId = await insertPerson(tx, municipalityId, fullName);
  const [created] = await tx
    .insert(membership)
    .values({ committeeId, personId, positionTitle, effectiveFrom, status: 'active' })
    .returning({ id: membership.id });
  if (!created) throw new Error('membership insert returned no row');
  await auditChair(tx, municipalityId, 'add', created.id, null, {
    schoolId,
    fullName,
    positionTitle,
    personId,
    ...(effectiveFrom !== null && { effectiveFrom }),
  });
  return created.id;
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
    const committeeId = await committeeFor(tx, municipalityId, { school: found, year, rows });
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
