import { and, eq, ne, sql } from 'drizzle-orm';
import type { Db } from '@/db/client';
import { academicYear, auditLog, membership, person } from '@/db/schema';

/**
 * What the admin's writes have in common: one change at a time per municipality, an audit row in the same
 * transaction, the floor of an end date, and the rule for renaming a person.
 */

export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
export type AuditValues = Record<string, string | number | boolean | null | string[]>;

/** Held until the transaction ends: changes in one municipality run one at a time. */
export async function lockMunicipality(tx: Tx, municipalityId: string): Promise<void> {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`admin:${municipalityId}`}))`);
}

type AuditEntry = {
  municipalityId: string;
  action: string;
  targetType: 'membership' | 'school' | 'event' | 'event_type' | 'library_item' | 'protocol' | 'supplier';
  targetId: string;
  before: AuditValues | null;
  after: AuditValues;
};

export function writeAudit(tx: Tx, entry: AuditEntry): Promise<void> {
  return writeAudits(tx, [entry]);
}

export async function writeAudits(tx: Tx, entries: AuditEntry[]): Promise<void> {
  await tx.insert(auditLog).values(entries.map((entry) => ({ actor: 'admin', ...entry })));
}

export async function currentYear(
  db: Db | Tx,
  municipalityId: string,
): Promise<{ id: string; startsOn: string; endsOn: string } | null> {
  const [found] = await db
    .select({ id: academicYear.id, startsOn: academicYear.startsOn, endsOn: academicYear.endsOn })
    .from(academicYear)
    .where(and(eq(academicYear.municipalityId, municipalityId), eq(academicYear.isCurrent, true)));
  return found ?? null;
}

/**
 * The earliest day a membership can have ended: its own start; when that is unknown, the start of the academic
 * year, unless the year has not begun yet.
 */
export function endFloor(effectiveFrom: string | null, yearStartsOn: string, today: string): string | null {
  return effectiveFrom ?? (yearStartsOn <= today ? yearStartsOn : null);
}

/**
 * The floor for a school's chairperson. With an unknown start it is also not before the last former
 * chairperson's end, so that two terms never overlap.
 */
export function chairEndFloor(
  effectiveFrom: string | null,
  yearStartsOn: string,
  today: string,
  formerEnds: readonly (string | null)[],
): string | null {
  if (effectiveFrom !== null) return effectiveFrom;
  // ISO dates compare as text.
  const known = [endFloor(null, yearStartsOn, today), ...formerEnds].filter((date) => date !== null);
  return known.sort().at(-1) ?? null;
}

/** The same, for a page's date input. */
export async function getEndDateFloor(
  db: Db,
  municipalityId: string,
  effectiveFrom: string | null,
  today: string,
): Promise<string | null> {
  const year = await currentYear(db, municipalityId);
  return year ? endFloor(effectiveFrom, year.startsOn, today) : effectiveFrom;
}

/**
 * Gives a membership's person a corrected name, and returns the id of the person it should point to. A person
 * shown by another membership (a past year, say) is left as it is: this one gets its own.
 */
export async function renamePerson(
  tx: Tx,
  municipalityId: string,
  current: { membershipId: string; personId: string },
  fullName: string,
): Promise<string> {
  const others = await tx.$count(
    membership,
    and(eq(membership.personId, current.personId), ne(membership.id, current.membershipId)),
  );
  if (others === 0) {
    await tx.update(person).set({ fullName }).where(eq(person.id, current.personId));
    return current.personId;
  }
  return insertPerson(tx, municipalityId, fullName);
}

export async function insertPerson(tx: Tx, municipalityId: string, fullName: string): Promise<string> {
  const [created] = await tx.insert(person).values({ municipalityId, fullName }).returning({ id: person.id });
  if (!created) throw new Error('person insert returned no row');
  return created.id;
}
