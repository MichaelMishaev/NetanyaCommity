import 'server-only';
import { loadState, type LoadState } from '@/components/suppliers/load-state';
import { getDb } from '@/db/client';
import type { PublicEvent } from '@/server/contracts';
import { listPublicEvents } from '@/server/events';
import { resolveMunicipality } from '@/server/municipality';

async function readEvents(): Promise<PublicEvent[]> {
  const db = getDb();
  const { id } = await resolveMunicipality(db);
  return listPublicEvents(db, id, new Date());
}

/** All the year's events. Callers first `await connection()`, so `next build` reads no database. */
export function loadEvents(): Promise<LoadState<PublicEvent[]>> {
  return loadState('events.list.load_failed', readEvents);
}

/** The home's events. A failed read is logged and shows as none, so the rest of the page still renders. */
export async function loadHomeEvents(): Promise<PublicEvent[]> {
  const state = await loadState('home.events.load_failed', readEvents);
  return state.kind === 'ok' ? state.data : [];
}
