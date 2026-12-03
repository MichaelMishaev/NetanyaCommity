import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSupplierRevisionProof, verifySupplierRevisionProof } from './revision-proof';

vi.mock('server-only', () => ({}));

const vendorId = '905bc856-1518-4619-95a3-eaca56e732f8';
const otherVendorId = '0902c856-1518-4619-95a3-eaca56e732f8';
const version = 7;

beforeEach(() => {
  vi.stubEnv('ADMIN_SESSION_SECRET', 'vendor-revision-proof-unit-test-only');
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('vendor revision proof', () => {
  it('accepts only the vendor and version used to mint the proof', () => {
    const proof = createSupplierRevisionProof(vendorId, version);

    expect(verifySupplierRevisionProof(vendorId, version, proof)).toBe(true);
    expect(verifySupplierRevisionProof(otherVendorId, version, proof)).toBe(false);
    expect(verifySupplierRevisionProof(vendorId, version + 1, proof)).toBe(false);
  });

  it('rejects malformed, shortened, and changed proofs', () => {
    const proof = createSupplierRevisionProof(vendorId, version);
    const changed = (proof[0] === 'A' ? 'B' : 'A') + proof.slice(1);

    for (const candidate of ['', proof.slice(1), proof + '=', '+' + proof.slice(1), changed]) {
      expect(verifySupplierRevisionProof(vendorId, version, candidate)).toBe(false);
    }
  });

  it('uses a stable local signing key when the environment secret is absent', () => {
    const configuredProof = createSupplierRevisionProof(vendorId, version);
    vi.stubEnv('ADMIN_SESSION_SECRET', undefined);
    const proof = createSupplierRevisionProof(vendorId, version);

    expect(verifySupplierRevisionProof(vendorId, version, proof)).toBe(true);
    expect(verifySupplierRevisionProof(vendorId, version, configuredProof)).toBe(false);
    expect(verifySupplierRevisionProof(otherVendorId, version, proof)).toBe(false);
  });
});
