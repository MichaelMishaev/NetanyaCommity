import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Db } from '@/db/client';
import { auditLog, supplier, supplierCategoryLink, supplierRevision } from '@/db/schema';
import { nameKey } from '@/lib/name-key';
import type { SupplierDetails } from '@/server/contracts';
import { isUniqueViolation } from '@/server/db-error';
import { replaceCategoryLinks, sameDetails, sortedIds } from '@/server/suppliers/service';
import { clean } from '@/server/suppliers/validation';
import { writeAudit, type Tx } from '../changes';

const version = z.coerce.number().int().min(1).max(2_147_483_646);
const fields = {
  id: z.uuid(),
  version,
  reason: z.string().overwrite(clean).trim().min(1).max(400),
};
export const moderationInput = z.discriminatedUnion('action', [
  z.object({ ...fields, action: z.literal('archive') }),
  z.object({ ...fields, action: z.literal('revert'), revision: version }),
  z.object({
    ...fields,
    action: z.literal('hide'),
    revision: version,
    replacement: z.union([z.literal('archive'), version]).optional(),
  }),
]);

type ModerationResult =
  | { ok: true }
  | { ok: false; reason: 'not_found' | 'conflict' | 'invalid' | 'duplicate' };

const supplierFields = { name: supplier.name, address: supplier.address, phone: supplier.phone, note: supplier.note };
const revisionFields = {
  name: supplierRevision.name, address: supplierRevision.address, phone: supplierRevision.phone,
  note: supplierRevision.note, categoryIds: supplierRevision.categoryIds,
};
const snapshots = {
  ...revisionFields,
  revision: supplierRevision.revision,
  action: supplierRevision.action,
  editorName: supplierRevision.editorName,
  createdAt: supplierRevision.createdAt,
};

async function hiddenRevisions(db: Db | Tx, municipalityId: string, id: string): Promise<number[]> {
  const rows = await db
    .select({ revision: sql<number>`(${auditLog.after}->>'hiddenRevision')::integer` })
    .from(auditLog)
    .where(and(
      eq(auditLog.municipalityId, municipalityId),
      eq(auditLog.targetType, 'supplier'),
      eq(auditLog.targetId, id),
      eq(auditLog.action, 'hide'),
    ));
  return rows.map(({ revision }) => revision);
}

export function sameSnapshot(a: SupplierDetails, b: SupplierDetails): boolean {
  return sameDetails(a, b);
}

/** Every type linked to the vendor, archived ones too. */
async function linkedTypes(db: Db | Tx, municipalityId: string, id: string): Promise<string[]> {
  const rows = await db
    .select({ id: supplierCategoryLink.categoryId })
    .from(supplierCategoryLink)
    .where(and(eq(supplierCategoryLink.municipalityId, municipalityId), eq(supplierCategoryLink.supplierId, id)));
  return sortedIds(rows.map((row) => row.id));
}

export function listAdminSuppliers(db: Db, municipalityId: string) {
  return db
    .select({ id: supplier.id, name: supplier.name, status: supplier.status })
    .from(supplier)
    .where(eq(supplier.municipalityId, municipalityId))
    .orderBy(asc(supplier.status), sql`${supplier.name} COLLATE "he-IL-x-icu"`, asc(supplier.id));
}

export async function getAdminSupplier(db: Db, municipalityId: string, id: string) {
  if (!z.uuid().safeParse(id).success) return null;
  const [current] = await db
    .select({ ...supplierFields, id: supplier.id, version: supplier.version, status: supplier.status })
    .from(supplier)
    .where(and(eq(supplier.municipalityId, municipalityId), eq(supplier.id, id)));
  if (!current) return null;

  const [categoryIds, revisions, hidden] = await Promise.all([
    linkedTypes(db, municipalityId, id),
    db.select(snapshots).from(supplierRevision).where(eq(supplierRevision.supplierId, id))
      .orderBy(desc(supplierRevision.revision)),
    hiddenRevisions(db, municipalityId, id),
  ]);
  return { current: { ...current, categoryIds }, revisions, hidden };
}

/** Lock the vendor so visibility, snapshot and audit updates commit together. */
export async function moderateSupplier(
  db: Db,
  municipalityId: string,
  input: z.input<typeof moderationInput>,
): Promise<ModerationResult> {
  const parsed = moderationInput.safeParse(input);
  if (!parsed.success) return { ok: false, reason: 'invalid' };
  const change = parsed.data;

  try {
    return await db.transaction(async (tx) => {
      const [row] = await tx
        .select({ ...supplierFields, version: supplier.version, status: supplier.status })
        .from(supplier)
        .where(and(eq(supplier.id, change.id), eq(supplier.municipalityId, municipalityId)))
        .for('update');

      if (!row) return { ok: false, reason: 'not_found' };
      const current = { ...row, categoryIds: await linkedTypes(tx, municipalityId, change.id) };
      if (current.version !== change.version || current.status === 'archived') {
        return { ok: false, reason: 'conflict' };
      }

      const revisions = await tx.select({ ...revisionFields, revision: supplierRevision.revision })
        .from(supplierRevision)
        .where(eq(supplierRevision.supplierId, change.id));
      const hidden = await hiddenRevisions(tx, municipalityId, change.id);

      let next: SupplierDetails = {
        name: current.name, address: current.address, phone: current.phone, note: current.note,
        categoryIds: current.categoryIds,
      };
      let status: 'active' | 'archived' = 'active';
      let replacementRevision: number | null = null;
      let hiddenRevision: number | null = null;

      if (change.action === 'archive') {
        status = 'archived';
      } else if (change.action === 'revert') {
        replacementRevision = change.revision;
      } else {
        const revision = revisions.find((item) => item.revision === change.revision);
        if (!revision || hidden.includes(revision.revision)) {
          return { ok: false, reason: 'invalid' };
        }
        hiddenRevision = change.revision;
        hidden.push(change.revision);

        if (sameSnapshot(revision, current)) {
          if (change.replacement === undefined) return { ok: false, reason: 'invalid' };
          if (change.replacement === 'archive') {
            status = 'archived';
          } else {
            replacementRevision = change.replacement;
          }
        } else if (change.replacement !== undefined) {
          return { ok: false, reason: 'invalid' };
        }
      }

      if (replacementRevision !== null) {
        const revision = revisions.find((item) => item.revision === replacementRevision);
        if (!revision || revision.revision >= current.version || revisions.some((item) =>
          hidden.includes(item.revision) && sameSnapshot(item, revision)
        )) {
          return { ok: false, reason: 'invalid' };
        }
        // A revision with no types recorded is older than types: the vendor keeps the ones it has, except
        // those that a hidden revision holds and no usable revision up to the restored one does.
        const kept = new Set(revisions
          .filter((item) => item.revision <= revision.revision && !hidden.includes(item.revision))
          .flatMap((item) => item.categoryIds));
        const dropped = new Set(revisions
          .filter((item) => hidden.includes(item.revision))
          .flatMap((item) => item.categoryIds)
          .filter((id) => !kept.has(id)));
        next = {
          name: revision.name, address: revision.address, phone: revision.phone, note: revision.note,
          categoryIds: revision.categoryIds.length > 0
            ? sortedIds(revision.categoryIds)
            : current.categoryIds.filter((id) => !dropped.has(id)),
        };
      }

      const nextVersion = current.version + 1;
      const { categoryIds, ...nextFields } = next;
      await tx.update(supplier).set({
        ...nextFields, status, nameKey: nameKey(next.name), version: nextVersion, updatedAt: sql`now()`,
      }).where(and(eq(supplier.id, change.id), eq(supplier.municipalityId, municipalityId)));
      if (replacementRevision !== null) await replaceCategoryLinks(tx, municipalityId, change.id, categoryIds);
      await tx.insert(supplierRevision).values({
        ...next, supplierId: change.id, revision: nextVersion, action: 'update', editorName: 'מנהל',
      });
      await writeAudit(tx, {
        municipalityId, action: change.action, targetType: 'supplier', targetId: change.id,
        before: { status: current.status, version: current.version },
        after: { status, version: nextVersion, reason: change.reason, hiddenRevision, replacementRevision },
      });
      return { ok: true };
    });
  } catch (error) {
    if (isUniqueViolation(error, 'supplier_name_key')) return { ok: false, reason: 'duplicate' };
    throw error;
  }
}
