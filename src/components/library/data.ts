import 'server-only';
import { loadState, type LoadState } from '@/components/suppliers/load-state';
import { getDb } from '@/db/client';
import { listPublicLibrary } from '@/server/library';
import { resolveMunicipality } from '@/server/municipality';

export type PublicLibrary = Awaited<ReturnType<typeof listPublicLibrary>>;

async function read(search?: string): Promise<PublicLibrary> {
  const db = getDb();
  const { id } = await resolveMunicipality(db);
  return listPublicLibrary(db, id, search);
}

/** The visible files by category. Callers first `await connection()`, so `next build` reads no database. */
export function loadLibrary(search?: string): Promise<LoadState<PublicLibrary>> {
  return loadState('library.list.load_failed', () => read(search));
}

/** The home's library. A failed read is logged and shows as empty, so the rest of the page still renders. */
export async function loadHomeLibrary(): Promise<PublicLibrary> {
  const state = await loadState('home.library.load_failed', () => read());
  return state.kind === 'ok' ? state.data : [];
}
