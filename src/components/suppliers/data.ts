import 'server-only';
import { cache } from 'react';
import { getDb } from '@/db/client';
import type { Supplier, SupplierFields, SupplierListItem } from '@/server/contracts';
import { resolveMunicipality } from '@/server/municipality';
import { getConflictBase, getSupplier, listSuppliers } from '@/server/suppliers/service';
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

/**
 * The values a vendor had at `version`: its revision of that number (each save writes version n and
 * revision n together). Null when there is none or the read fails (logged); the conflict merge then leaves
 * the typed values as they are.
 */
export async function loadRevisionFields(id: string, version: number): Promise<SupplierFields | null> {
  const state = await loadState('suppliers.conflict.base_load_failed', async () => {
    const db = getDb();
    const municipality = await resolveMunicipality(db);
    return getConflictBase(db, municipality.id, id, version);
  });
  return state.kind === 'ok' ? state.data : null;
}
