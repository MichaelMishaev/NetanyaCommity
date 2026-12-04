import { and, eq, sql } from 'drizzle-orm';
import { nameKey } from '@/lib/name-key';
import type { SupplierFields } from '@/server/contracts';
import { insertSupplierWithRevision } from '@/server/suppliers/service';
import { parseSupplierFields } from '@/server/suppliers/validation';
import type { Db } from '../client';
import { academicYear, committee, membership, municipality, person, supplier, supplierCategory } from '../schema';
import type { SeedData, SeedReport } from './types';

/** Runs every seed supplier through the same validation as a visitor's form; throws on the first bad one. */
function parseSuppliers(data: SeedData): { fields: SupplierFields; editorName: string | null }[] {
  const seen = new Set<string>();
  return data.suppliers.map((raw) => {
    const parsed = parseSupplierFields({
      name: raw.name,
      address: raw.address ?? '',
      phone: raw.phone ?? '',
      note: raw.note ?? '',
      editorName: data.importEditorName,
    });
    if (!parsed.ok) {
      throw new Error(`Invalid seed supplier "${raw.name}": ${JSON.stringify(parsed.errors)}`);
    }
    const key = nameKey(parsed.fields.name);
    if (seen.has(key)) throw new Error(`Duplicate seed supplier "${raw.name}"`);
    seen.add(key);
    return { fields: parsed.fields, editorName: parsed.editorName };
  });
}

/**
 * Idempotent: inserts only what is missing, keyed by natural keys, in one transaction, and never updates a
 * row. Memberships are seeded only while the committee has none, and suppliers only while the municipality
 * has none, so later edits (renames, former members) are never undone or duplicated. Vendor types are added by
 * name when missing.
 */
export async function seed(db: Db, data: SeedData): Promise<SeedReport> {
  const suppliers = parseSuppliers(data);

  return db.transaction(async (tx) => {
    // Serializes concurrent runs for one municipality, so the "has none" checks below cannot race.
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`seed:${data.municipality.slug}`}))`);

    const report: SeedReport = { municipality: false, academicYear: false, committee: false, memberships: 0, suppliers: 0, categories: 0 };

    let [city] = await tx
      .select({ id: municipality.id })
      .from(municipality)
      .where(eq(municipality.slug, data.municipality.slug));
    if (!city) {
      [city] = await tx.insert(municipality).values(data.municipality).returning({ id: municipality.id });
      report.municipality = true;
    }
    if (!city) throw new Error('municipality insert returned no row');
    const municipalityId = city.id;

    let [year] = await tx
      .select({ id: academicYear.id })
      .from(academicYear)
      .where(and(eq(academicYear.municipalityId, municipalityId), eq(academicYear.label, data.academicYear.label)));
    if (!year) {
      const hasCurrent =
        (await tx.$count(academicYear, and(eq(academicYear.municipalityId, municipalityId), eq(academicYear.isCurrent, true)))) > 0;
      [year] = await tx
        .insert(academicYear)
        .values({ municipalityId, ...data.academicYear, isCurrent: !hasCurrent })
        .returning({ id: academicYear.id });
      report.academicYear = true;
    }
    if (!year) throw new Error('academic year insert returned no row');
    const academicYearId = year.id;

    let [citywide] = await tx
      .select({ id: committee.id })
      .from(committee)
      .where(
        and(
          eq(committee.municipalityId, municipalityId),
          eq(committee.academicYearId, academicYearId),
          eq(committee.scope, 'citywide'),
        ),
      );
    if (!citywide) {
      [citywide] = await tx
        .insert(committee)
        .values({ municipalityId, academicYearId, scope: 'citywide', name: data.citywideCommittee.name })
        .returning({ id: committee.id });
      report.committee = true;
    }
    if (!citywide) throw new Error('committee insert returned no row');
    const committeeId = citywide.id;

    if ((await tx.$count(membership, eq(membership.committeeId, committeeId))) === 0) {
      for (const [index, member] of data.citywideCommittee.members.entries()) {
        const [created] = await tx
          .insert(person)
          .values({ municipalityId, fullName: member.fullName })
          .returning({ id: person.id });
        if (!created) throw new Error('person insert returned no row');
        await tx.insert(membership).values({
          committeeId,
          personId: created.id,
          positionTitle: member.positionTitle,
          sortOrder: index + 1,
          status: 'active',
        });
        report.memberships += 1;
      }
    }

    for (const [index, category] of data.categories.entries()) {
      const added = await tx
        .insert(supplierCategory)
        .values({ municipalityId, ...category, nameKey: nameKey(category.name), sortOrder: index + 1 })
        .onConflictDoNothing({ target: [supplierCategory.municipalityId, supplierCategory.nameKey] })
        .returning({ id: supplierCategory.id });
      report.categories += added.length;
    }

    if ((await tx.$count(supplier, eq(supplier.municipalityId, municipalityId))) === 0) {
      for (const { fields, editorName } of suppliers) {
        await insertSupplierWithRevision(tx, municipalityId, { ...fields, categoryIds: [] }, editorName);
        report.suppliers += 1;
      }
    }

    return report;
  });
}
