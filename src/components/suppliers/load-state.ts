import { unstable_rethrow } from 'next/navigation';
import { logError } from '@/lib/log';

export type LoadState<T> = { kind: 'ok'; data: T } | { kind: 'not_found' } | { kind: 'error' };

/**
 * Runs a page's read and says what the page shows: the data, nothing found (`null`, for an unknown id), or
 * `error` when the database fails, so the page shows its error state instead of crashing. Logs a failure once.
 */
export async function loadState<T>(event: string, load: () => Promise<T | null>): Promise<LoadState<T>> {
  try {
    const data = await load();
    return data === null ? { kind: 'not_found' } : { kind: 'ok', data };
  } catch (error) {
    // Next's own control-flow errors (redirect, notFound, dynamic rendering) must pass through.
    unstable_rethrow(error);
    logError(event, error);
    return { kind: 'error' };
  }
}
