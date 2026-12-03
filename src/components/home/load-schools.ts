import { unstable_rethrow } from 'next/navigation';
import { logError } from '@/lib/log';
import type { PublicSchool } from '@/server/contracts';

/** The home's schools. A failed read is logged and shows as none, so the rest of the page still renders. */
export async function loadSchools(load: () => Promise<PublicSchool[]>): Promise<PublicSchool[]> {
  try {
    return await load();
  } catch (error) {
    // Next's own control-flow errors must pass through.
    unstable_rethrow(error);
    logError('home.schools.load_failed', error);
    return [];
  }
}
