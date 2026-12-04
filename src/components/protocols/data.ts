import 'server-only';
import { cache } from 'react';
import { loadState, type LoadState } from '@/components/suppliers/load-state';
import { getDb } from '@/db/client';
import { resolveMunicipality } from '@/server/municipality';
import { getPublicProtocol, listPublicProtocols } from '@/server/protocols';

async function readProtocols() {
  const db = getDb();
  const { id } = await resolveMunicipality(db);
  return listPublicProtocols(db, id);
}

/** The visible protocols. Callers first `await connection()`, so `next build` reads no database. */
export function loadProtocols() {
  return loadState('protocols.list.load_failed', readProtocols);
}

/**
 * One visible protocol; `not_found` for an unknown, hidden or archived one. Read once per request: the page and
 * its `generateMetadata` share it.
 */
export const loadProtocol = cache((protocolId: string) =>
  loadState('protocols.one.load_failed', async () => {
    const db = getDb();
    const { id } = await resolveMunicipality(db);
    return getPublicProtocol(db, id, protocolId);
  }),
);

export type ProtocolList = Awaited<ReturnType<typeof readProtocols>>;
export type ProtocolState = LoadState<NonNullable<Awaited<ReturnType<typeof getPublicProtocol>>>>;

/** The home's protocols. A failed read is logged and shows as none, so the rest of the page still renders. */
export async function loadHomeProtocols(): Promise<ProtocolList> {
  const state = await loadState('home.protocols.load_failed', readProtocols);
  return state.kind === 'ok' ? state.data : [];
}
