import { beforeEach, describe, expect, it, vi } from 'vitest';
import AdminSupplierPage from './page';

const { getDb, getAdminSupplier, requireAdmin, resolveMunicipality } = vi.hoisted(() => ({
  getDb: vi.fn(),
  getAdminSupplier: vi.fn(),
  requireAdmin: vi.fn(),
  resolveMunicipality: vi.fn(),
}));

const denied = new Error('redirect to admin login');
const missing = new Error('vendor not found');
const vendorId = 'b175bbd1-2f86-4c64-9fe3-16463465f001';
const municipality = { id: '37647f9e-d65c-4be1-ba34-2870aacbd724' };
const db = {};

vi.mock('next/navigation', () => ({
  notFound: () => { throw missing; },
}));
vi.mock('@/components/admin/VendorModerationForm', () => ({ VendorModerationForm: () => null }));
vi.mock('@/db/client', () => ({ getDb }));
vi.mock('@/server/admin/guard', () => ({ requireAdmin }));
vi.mock('@/server/municipality', () => ({ resolveMunicipality }));
vi.mock('@/server/admin/suppliers/moderation', () => ({ getAdminSupplier }));

function openVendor() {
  return AdminSupplierPage({ params: Promise.resolve({ id: vendorId }) });
}

beforeEach(() => {
  vi.resetAllMocks();
  getDb.mockReturnValue(db);
  resolveMunicipality.mockResolvedValue(municipality);
});

describe('admin supplier history read (F04-M02)', () => {
  it('requires authentication before reaching the database', async () => {
    requireAdmin.mockRejectedValue(denied);

    await expect(openVendor()).rejects.toBe(denied);
    expect(getDb).not.toHaveBeenCalled();
    expect(getAdminSupplier).not.toHaveBeenCalled();
  });

  it('looks up the vendor in the current municipality and withholds history when that lookup fails', async () => {
    getAdminSupplier.mockResolvedValue(null);

    await expect(openVendor()).rejects.toBe(missing);
    expect(getAdminSupplier).toHaveBeenCalledExactlyOnceWith(db, municipality.id, vendorId);
  });
});
