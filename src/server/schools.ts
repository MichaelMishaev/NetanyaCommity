import { and, asc, eq, sql } from 'drizzle-orm';
import type { Db } from '@/db/client';
import { academicYear, committee, membership, person, school } from '@/db/schema';
import type { PublicSchool } from './contracts';

/**
 * The municipality's active schools in Hebrew order, each with the name and position of its chairperson: the
 * active member of the school's committee in the current academic year, or null.
 */
export async function listPublicSchools(db: Db, municipalityId: string): Promise<PublicSchool[]> {
  const [schools, chairs] = await Promise.all([
    db
      .select({ id: school.id, name: school.name })
      .from(school)
      .where(and(eq(school.municipalityId, municipalityId), eq(school.status, 'active')))
      .orderBy(sql`${school.name} COLLATE "he-IL-x-icu"`, asc(school.id)),
    db
      .select({ schoolId: committee.schoolId, fullName: person.fullName, positionTitle: membership.positionTitle })
      .from(membership)
      .innerJoin(committee, eq(committee.id, membership.committeeId))
      .innerJoin(academicYear, eq(academicYear.id, committee.academicYearId))
      .innerJoin(person, eq(person.id, membership.personId))
      .where(
        and(
          eq(committee.municipalityId, municipalityId),
          eq(committee.scope, 'school'),
          eq(academicYear.municipalityId, municipalityId),
          eq(academicYear.isCurrent, true),
          eq(membership.status, 'active'),
          eq(person.municipalityId, municipalityId),
        ),
      ),
  ]);
  const chairOf = new Map(chairs.map(({ schoolId, fullName, positionTitle }) => [schoolId, { fullName, positionTitle }]));
  return schools.map(({ id, name }) => ({ id, name, chair: chairOf.get(id) ?? null }));
}
