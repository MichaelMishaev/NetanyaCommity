import 'server-only';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const localSecret = randomBytes(32);

/** Issue a proof only for a currently public version rendered in an edit form or conflict response. */
export function createSupplierRevisionProof(id: string, version: number): string {
  const key = process.env.ADMIN_SESSION_SECRET || localSecret;
  return createHmac('sha256', key)
    .update('public-supplier-edit\0')
    .update(JSON.stringify([id, version]))
    .digest('base64url');
}

export function verifySupplierRevisionProof(id: string, version: number, proof: string): boolean {
  if (!/^[A-Za-z0-9_-]{43}$/.test(proof)) return false;
  return timingSafeEqual(Buffer.from(proof), Buffer.from(createSupplierRevisionProof(id, version)));
}
