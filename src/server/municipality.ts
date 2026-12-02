import { eq } from 'drizzle-orm';
import type { Db } from '@/db/client';
import { municipality } from '@/db/schema';
import type { Municipality } from './contracts';

/** The municipality this deployment serves, named by MUNICIPALITY_SLUG (default 'netanya'; empty means unset). */
export async function resolveMunicipality(db: Db): Promise<Municipality> {
  const slug = process.env.MUNICIPALITY_SLUG || 'netanya';
  const [row] = await db
    .select({ id: municipality.id, slug: municipality.slug, name: municipality.name })
    .from(municipality)
    .where(eq(municipality.slug, slug));
  if (!row) throw new Error('municipality not found');
  return row;
}
