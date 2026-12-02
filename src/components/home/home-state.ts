import { unstable_rethrow } from 'next/navigation';
import { logError } from '@/lib/log';
import type { Leadership } from '@/server/contracts';

/** What the home reads: the municipality's name and its current citywide leadership, if any. */
export type HomeData = { municipalityName: string; leadership: Leadership | null };

export type LeadershipState = { kind: 'ok'; leadership: Leadership } | { kind: 'empty' } | { kind: 'error' };

/** What the home shows. The city and the year are null when unknown; the head then leaves them out. */
export type HomeState = { municipalityName: string | null; yearLabel: string | null; leadership: LeadershipState };

/**
 * Reads the home's data and says what it shows: no current committee or no members is an `empty`
 * leadership; a failure (the database is down) is `error`, logged once, so only the leadership section
 * shows it and the rest of the page still renders.
 */
export async function loadHomeState(load: () => Promise<HomeData>): Promise<HomeState> {
  try {
    const { municipalityName, leadership } = await load();
    return {
      municipalityName,
      yearLabel: leadership?.academicYearLabel ?? null,
      leadership: !leadership || leadership.members.length === 0 ? { kind: 'empty' } : { kind: 'ok', leadership },
    };
  } catch (error) {
    // Next's own control-flow errors (redirect, notFound, dynamic rendering) must pass through.
    unstable_rethrow(error);
    logError('home.leadership.load_failed', error);
    return { municipalityName: null, yearLabel: null, leadership: { kind: 'error' } };
  }
}
