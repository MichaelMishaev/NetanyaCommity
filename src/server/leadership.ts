import { and, asc, eq } from 'drizzle-orm';
import type { Db } from '@/db/client';
import { academicYear, committee, membership, person } from '@/db/schema';
import type { Leadership } from './contracts';

/**
 * The citywide committee of the municipality's current academic year, with its active members in
 * `sort_order`. Null when there is no current year or it has no citywide committee.
 */
export async function getCitywideLeadership(db: Db, municipalityId: string): Promise<Leadership | null> {
  const [found] = await db
    .select({ committeeId: committee.id, committeeName: committee.name, academicYearLabel: academicYear.label })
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
  if (!found) return null;

  const members = await db
    .select({ id: membership.id, fullName: person.fullName, positionTitle: membership.positionTitle })
    .from(membership)
    .innerJoin(person, eq(person.id, membership.personId))
    .where(
      and(
        eq(membership.committeeId, found.committeeId),
        eq(membership.status, 'active'),
        eq(person.municipalityId, municipalityId),
      ),
    )
    .orderBy(asc(membership.sortOrder), asc(membership.id));

  return { committeeName: found.committeeName, academicYearLabel: found.academicYearLabel, members };
}
