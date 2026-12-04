import 'server-only';
import { cache } from 'react';
import { getDb } from '@/db/client';
import type { Supplier, SupplierCategory, SupplierDetails, SupplierListItem } from '@/server/contracts';
import { resolveMunicipality } from '@/server/municipality';
import { listCategories } from '@/server/suppliers/categories';
import { getConflictBase, getSupplier, listSuppliers } from '@/server/suppliers/service';
import { loadState, type LoadState } from './load-state';

/** The vendors and their types. Callers first `await connection()`, so `next build` never touches the database. */
export function loadDirectory(): Promise<LoadState<{ suppliers: SupplierListItem[]; categories: SupplierCategory[] }>> {
  return loadState('suppliers.list.load_failed', async () => {
    const db = getDb();
    const municipality = await resolveMunicipality(db);
    const [suppliers, categories] = await Promise.all([
      listSuppliers(db, municipality.id),
      listCategories(db, municipality.id),
    ]);
    return { suppliers, categories };
  });
}

/** The active types, for the form and the vendor page. */
export const loadCategories = cache((): Promise<LoadState<SupplierCategory[]>> => {
  return loadState('suppliers.categories.load_failed', async () => {
    const db = getDb();
    const municipality = await resolveMunicipality(db);
    return listCategories(db, municipality.id);
  });
});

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
export async function loadRevisionFields(id: string, version: number): Promise<SupplierDetails | null> {
  const state = await loadState('suppliers.conflict.base_load_failed', async () => {
    const db = getDb();
    const municipality = await resolveMunicipality(db);
    return getConflictBase(db, municipality.id, id, version);
  });
  return state.kind === 'ok' ? state.data : null;
}
