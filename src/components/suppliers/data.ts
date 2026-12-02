import 'server-only';
import { cache } from 'react';
import { getDb } from '@/db/client';
import type { Supplier, SupplierFields, SupplierListItem, SupplierRevision } from '@/server/contracts';
import { resolveMunicipality } from '@/server/municipality';
import { getSupplier, listSupplierRevisions, listSuppliers } from '@/server/suppliers/service';
import { loadState, type LoadState } from './load-state';

/** The vendors list. Callers first `await connection()`, so `next build` never touches the database. */
export function loadSupplierList(): Promise<LoadState<SupplierListItem[]>> {
  return loadState('suppliers.list.load_failed', async () => {
    const db = getDb();
    const municipality = await resolveMunicipality(db);
    return listSuppliers(db, municipality.id);
  });
}

/**
 * One vendor; `not_found` for an unknown or malformed id. Read once per request: the page and its
 * `generateMetadata` share it.
 */
export const loadSupplier = cache((id: string): Promise<LoadState<Supplier>> => {
  return loadState('suppliers.detail.load_failed', async () => {
    const db = getDb();
    const municipality = await resolveMunicipality(db);
    return getSupplier(db, municipality.id, id);
  });
});

/** One vendor with its revisions, newest first. Read once per request, like `loadSupplier`. */
export const loadSupplierWithHistory = cache(
  (id: string): Promise<LoadState<{ supplier: Supplier; revisions: SupplierRevision[] }>> => {
    return loadState('suppliers.detail.load_failed', async () => {
      const db = getDb();
      const municipality = await resolveMunicipality(db);
      const supplier = await getSupplier(db, municipality.id, id);
      if (!supplier) return null;
      return { supplier, revisions: await listSupplierRevisions(db, municipality.id, id) };
    });
  },
);

/**
 * The values a vendor had at `version`: its revision of that number (each save writes version n and
 * revision n together). Null when there is none or the read fails (logged); the conflict merge then leaves
 * the typed values as they are.
 */
export async function loadRevisionFields(id: string, version: number): Promise<SupplierFields | null> {
  const state = await loadState('suppliers.conflict.base_load_failed', async () => {
    const db = getDb();
    const municipality = await resolveMunicipality(db);
    const revisions = await listSupplierRevisions(db, municipality.id, id);
    const match = revisions.find((revision) => revision.revision === version);
    return match ? { name: match.name, address: match.address, phone: match.phone } : null;
  });
  return state.kind === 'ok' ? state.data : null;
}
