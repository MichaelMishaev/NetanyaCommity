import type { SupplierField, SupplierFields, SupplierRevision } from '@/server/contracts';

export type TextChange = { field: SupplierField; before: string | null; after: string | null };
export type FieldChange = TextChange | { field: 'categories'; before: string[]; after: string[] };

/** A snapshot as the history compares it; the types may be left out. */
type Snapshot = SupplierFields & { categoryIds?: string[] };

/** How the history writes one revision: the values it was added with, or what it changed. */
export type RevisionSummary =
  | { kind: 'created'; values: { field: SupplierField; value: string }[] }
  | { kind: 'updated'; changes: FieldChange[] };

const ORDER: readonly SupplierField[] = ['name', 'address', 'phone', 'note'];

/**
 * What a revision changed. With no previous revision, the fields that have a value; otherwise only the
 * fields whose value differs. Always in the order name, address, phone, note, then the types.
 */
export function diffRevisions(prev: Snapshot | null, next: Snapshot): FieldChange[] {
  const changes: FieldChange[] = [];
  for (const field of ORDER) {
    const before = prev ? prev[field] : null;
    const after = next[field];
    if (before !== after) changes.push({ field, before, after });
  }
  const before = prev?.categoryIds ?? [];
  const after = next.categoryIds ?? [];
  if ([...before].sort().join() !== [...after].sort().join()) changes.push({ field: 'categories', before, after });
  return changes;
}

/**
 * One history entry. A creation, or a revision with nothing before it to compare with, lists its values
 * (no arrows, nothing empty); an update lists its changes against `prev`, the revision just before it.
 */
export function summarizeRevision(
  prev: Snapshot | null,
  next: Snapshot & Pick<SupplierRevision, 'action'>,
): RevisionSummary {
  if (next.action === 'create' || prev === null) {
    const values = ORDER.flatMap((field) => {
      const value = next[field];
      return value === null ? [] : [{ field, value }];
    });
    return { kind: 'created', values };
  }
  return { kind: 'updated', changes: diffRevisions(prev, next) };
}
