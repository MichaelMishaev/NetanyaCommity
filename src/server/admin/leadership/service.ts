import { and, asc, eq, sql } from 'drizzle-orm';
import type { Db } from '@/db/client';
import { academicYear, committee, membership, person } from '@/db/schema';
import type { AdminLeadership, AdminMember, MemberInput, MemberResult } from '../../contracts';
import { endFloor, insertPerson, lockMunicipality, renamePerson, writeAudit, type AuditValues, type Tx } from '../changes';
import { parseEndDate, parseMemberInput } from './validation';

/**
 * Editing the citywide leadership of the municipality's current academic year (docs/admin.md §4.4). Everything
 * is scoped to that one committee: any other membership id is "not found", so past years are never changed.
 * Nothing is deleted. Each change and its audit row are written in one transaction, and changes in one
 * municipality run one at a time. Callers check the session first.
 */

export { getEndDateFloor } from '../changes';

type Row = AdminMember & { personId: string; status: 'active' | 'former'; sortOrder: number };

const NOT_FOUND = { ok: false, reason: 'not_found' } as const;

async function currentCommittee(db: Db | Tx, municipalityId: string) {
  const [found] = await db
    .select({ id: committee.id, name: committee.name, yearLabel: academicYear.label, yearStartsOn: academicYear.startsOn })
    .from(committee)
    .innerJoin(academicYear, eq(academicYear.id, committee.academicYearId))
    .where(
      and(
        eq(committee.municipalityId, municipalityId),
        eq(committee.scope, 'citywide'),
        eq(academicYear.municipalityId, municipalityId),
        eq(academicYear.isCurrent, true),
      ),
    );
  return found ?? null;
}

/** The committee's memberships, active and former, in the order the home shows them. */
function memberRows(db: Db | Tx, municipalityId: string, committeeId: string): Promise<Row[]> {
  return db
    .select({
      id: membership.id,
      personId: membership.personId,
      fullName: person.fullName,
      positionTitle: membership.positionTitle,
      status: membership.status,
      sortOrder: membership.sortOrder,
      effectiveFrom: membership.effectiveFrom,
      effectiveTo: membership.effectiveTo,
    })
    .from(membership)
    .innerJoin(person, eq(person.id, membership.personId))
    .where(and(eq(membership.committeeId, committeeId), eq(person.municipalityId, municipalityId)))
    .orderBy(asc(membership.sortOrder), asc(membership.id));
}

function toAdminMember({ id, fullName, positionTitle, effectiveFrom, effectiveTo }: Row): AdminMember {
  return { id, fullName, positionTitle, effectiveFrom, effectiveTo };
}

export async function getAdminLeadership(db: Db, municipalityId: string): Promise<AdminLeadership | null> {
  const found = await currentCommittee(db, municipalityId);
  if (!found) return null;
  const rows = await memberRows(db, municipalityId, found.id);
  return {
    committeeName: found.name,
    academicYearLabel: found.yearLabel,
    active: rows.filter((row) => row.status === 'active').map(toAdminMember),
    // Newest end first; an unknown end date last.
    former: rows
      .filter((row) => row.status === 'former')
      .sort((a, b) => (b.effectiveTo ?? '').localeCompare(a.effectiveTo ?? ''))
      .map(toAdminMember),
  };
}

/** Runs one change to the current committee, alone in its municipality. `not_found` when there is none. */
function change(
  db: Db,
  municipalityId: string,
  run: (tx: Tx, committeeId: string, rows: Row[], yearStartsOn: string) => Promise<MemberResult>,
): Promise<MemberResult> {
  return db.transaction(async (tx) => {
    await lockMunicipality(tx, municipalityId);
    const found = await currentCommittee(tx, municipalityId);
    if (!found) return NOT_FOUND;
    return run(tx, found.id, await memberRows(tx, municipalityId, found.id), found.yearStartsOn);
  });
}

function audit(
  tx: Tx,
  municipalityId: string,
  action: 'add' | 'update' | 'move' | 'end' | 'restore',
  targetId: string,
  before: AuditValues | null,
  after: AuditValues,
): Promise<void> {
  return writeAudit(tx, { municipalityId, action: `membership.${action}`, targetType: 'membership', targetId, before, after });
}

/** After the last active member. */
function nextPlace(rows: Row[]): number {
  return Math.max(0, ...rows.filter((row) => row.status === 'active').map((row) => row.sortOrder)) + 1;
}

export async function addMember(db: Db, municipalityId: string, input: MemberInput): Promise<MemberResult> {
  const parsed = parseMemberInput(input);
  if (!parsed.ok) return { ok: false, reason: 'invalid', errors: parsed.errors };
  const { fullName, positionTitle } = parsed.fields;

  return change(db, municipalityId, async (tx, committeeId, rows) => {
    const personId = await insertPerson(tx, municipalityId, fullName);
    const sortOrder = nextPlace(rows);
    const [row] = await tx
      .insert(membership)
      .values({ committeeId, personId, positionTitle, sortOrder, status: 'active' })
      .returning({ id: membership.id });
    if (!row) throw new Error('membership insert returned no row');
    await audit(tx, municipalityId, 'add', row.id, null, { fullName, positionTitle, personId, sortOrder });
    return { ok: true, id: row.id, changed: true };
  });
}

export async function updateMember(
  db: Db,
  municipalityId: string,
  membershipId: string,
  input: MemberInput,
): Promise<MemberResult> {
  const parsed = parseMemberInput(input);
  if (!parsed.ok) return { ok: false, reason: 'invalid', errors: parsed.errors };
  const { fullName, positionTitle } = parsed.fields;

  return change(db, municipalityId, async (tx, _committeeId, rows) => {
    // Matched in memory, so a malformed id never reaches the database.
    const row = rows.find((candidate) => candidate.id === membershipId && candidate.status === 'active');
    if (!row) return NOT_FOUND;
    if (row.fullName === fullName && row.positionTitle === positionTitle) return { ok: true, id: row.id, changed: false };

    const personId =
      row.fullName === fullName
        ? row.personId
        : await renamePerson(tx, municipalityId, { membershipId: row.id, personId: row.personId }, fullName);
    await tx.update(membership).set({ personId, positionTitle }).where(eq(membership.id, row.id));
    await audit(
      tx,
      municipalityId,
      'update',
      row.id,
      { fullName: row.fullName, positionTitle: row.positionTitle, ...(personId !== row.personId && { personId: row.personId }) },
      { fullName, positionTitle, ...(personId !== row.personId && { personId }) },
    );
    return { ok: true, id: row.id, changed: true };
  });
}

/** Moves an active member up to `steps` places in one change; the list's ends stop it. */
export async function moveMember(
  db: Db,
  municipalityId: string,
  membershipId: string,
  direction: 'up' | 'down',
  steps = 1,
): Promise<MemberResult> {
  return change(db, municipalityId, async (tx, committeeId, rows) => {
    const order = rows.filter((row) => row.status === 'active').map((row) => row.id);
    const from = order.indexOf(membershipId);
    if (from < 0) return NOT_FOUND;
    const to = direction === 'up' ? Math.max(0, from - steps) : Math.min(order.length - 1, from + steps);
    if (to === from) return { ok: true, id: membershipId, changed: false };
    // In the order they are passed: the nearest first.
    const passed = direction === 'up' ? order.slice(to, from).reverse() : order.slice(from + 1, to + 1);
    order.splice(from, 1);
    order.splice(to, 0, membershipId);

    // One statement renumbers every active member 1..n.
    const places = sql.join(
      order.map((id, index) => sql`WHEN ${id}::uuid THEN ${index + 1}::integer`),
      sql` `,
    );
    await tx
      .update(membership)
      .set({ sortOrder: sql`CASE ${membership.id} ${places} ELSE ${membership.sortOrder} END` })
      .where(and(eq(membership.committeeId, committeeId), eq(membership.status, 'active')));
    await audit(tx, municipalityId, 'move', membershipId, { position: from + 1 }, { position: to + 1, passed });
    return { ok: true, id: membershipId, changed: true };
  });
}

export async function endMember(
  db: Db,
  municipalityId: string,
  membershipId: string,
  endDate: string,
  today: string,
): Promise<MemberResult> {
  return change(db, municipalityId, async (tx, _committeeId, rows, yearStartsOn) => {
    const row = rows.find((candidate) => candidate.id === membershipId);
    if (!row) return NOT_FOUND;
    if (row.status === 'former') return { ok: true, id: row.id, changed: false };
    const parsed = parseEndDate(endDate, today, endFloor(row.effectiveFrom, yearStartsOn, today));
    if (!parsed.ok) return { ok: false, reason: 'invalid', errors: { endDate: parsed.code } };

    await tx.update(membership).set({ status: 'former', effectiveTo: parsed.date }).where(eq(membership.id, row.id));
    await audit(
      tx,
      municipalityId,
      'end',
      row.id,
      { status: row.status, effectiveTo: row.effectiveTo, sortOrder: row.sortOrder },
      { status: 'former', effectiveTo: parsed.date, sortOrder: row.sortOrder },
    );
    return { ok: true, id: row.id, changed: true };
  });
}

export async function restoreMember(db: Db, municipalityId: string, membershipId: string): Promise<MemberResult> {
  return change(db, municipalityId, async (tx, _committeeId, rows) => {
    const row = rows.find((candidate) => candidate.id === membershipId);
    if (!row) return NOT_FOUND;
    if (row.status === 'active') return { ok: true, id: row.id, changed: false };

    const sortOrder = nextPlace(rows);
    await tx
      .update(membership)
      .set({ status: 'active', effectiveTo: null, sortOrder })
      .where(eq(membership.id, row.id));
    await audit(
      tx,
      municipalityId,
      'restore',
      row.id,
      { status: row.status, effectiveTo: row.effectiveTo, sortOrder: row.sortOrder },
      { status: 'active', effectiveTo: null, sortOrder },
    );
    return { ok: true, id: row.id, changed: true };
  });
}
