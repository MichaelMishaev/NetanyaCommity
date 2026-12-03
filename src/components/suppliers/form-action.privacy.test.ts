import { beforeEach, describe, expect, it, vi } from 'vitest';
import { saveSupplierFormAction } from './form-action';

const { loadRevisionFields, saveSupplierAction, verifySupplierRevisionProof } = vi.hoisted(() => ({
  loadRevisionFields: vi.fn(),
  saveSupplierAction: vi.fn(),
  verifySupplierRevisionProof: vi.fn(),
}));

vi.mock('@/server/suppliers/actions', () => ({ saveSupplierAction }));
vi.mock('@/server/suppliers/revision-proof', () => ({
  createSupplierRevisionProof: vi.fn(() => 'current-version-proof'),
  verifySupplierRevisionProof,
}));
vi.mock('./data', () => ({ loadRevisionFields }));

const vendorId = '905bc856-1518-4619-95a3-eaca56e732f8';
const submitted = { name: 'ספק בדיקה', address: 'כתובת קודמת', phone: '0501234567', editorName: 'עורך בדיקה' };
const old = { name: submitted.name, address: submitted.address, phone: null };
const current = { id: vendorId, version: 2, updatedAt: new Date(0), ...old, address: 'כתובת נוכחית' };

function editForm(proof?: string) {
  const form = new FormData();
  form.set('id', vendorId);
  form.set('version', '1');
  if (proof !== undefined) form.set('revisionProof', proof);
  return form;
}

beforeEach(() => {
  vi.clearAllMocks();
  saveSupplierAction.mockResolvedValue({ status: 'conflict', values: submitted, current });
  loadRevisionFields.mockResolvedValue(old);
  verifySupplierRevisionProof.mockImplementation((id, version, proof) =>
    id === vendorId && version === 1 && proof === 'exact-vendor-version-proof',
  );
});

describe('public vendor edit conflict privacy', () => {
  it.each([undefined, 'unverified-proof'])('keeps typed values without reading history when proof is %s', async (proof) => {
    const result = await saveSupplierFormAction({ status: 'idle' }, editForm(proof));

    expect(loadRevisionFields).not.toHaveBeenCalled();
    expect(result).toMatchObject({ status: 'conflict', current, values: submitted, merged: false });
  });

  it('merges a legitimate edit with proof for the exact vendor and base version', async () => {
    const result = await saveSupplierFormAction({ status: 'idle' }, editForm('exact-vendor-version-proof'));

    expect(verifySupplierRevisionProof).toHaveBeenCalledWith(vendorId, 1, 'exact-vendor-version-proof');
    expect(loadRevisionFields).toHaveBeenCalledWith(vendorId, 1);
    expect(result).toMatchObject({
      status: 'conflict', current, merged: true,
      values: { ...submitted, address: current.address },
    });
  });
});
