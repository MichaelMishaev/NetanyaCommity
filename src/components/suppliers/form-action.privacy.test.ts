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
const submitted = {
  name: 'ספק בדיקה', address: 'כתובת קודמת', phone: '0501234567', editorName: 'עורך בדיקה',
  note: '', categoryIds: ['type-a'], newCategory: '', confirmedNewCategory: '',
};
const old = { name: submitted.name, address: submitted.address, phone: null, note: null, categoryIds: ['type-a'] };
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

describe('vendor form: picking a type and confirming a new one', () => {
  function pickForm(pick: string, proof: string) {
    const form = editForm(proof);
    form.set('name', 'ספק בדיקה');
    form.set('newCategory', 'סוג חדש');
    form.append('categoryIds', 'type-a');
    form.set('pickCategory', pick);
    return form;
  }

  it('answers picking without calling the save, keeping the proof', async () => {
    const result = await saveSupplierFormAction({ status: 'idle' }, pickForm('type-b', 'exact-vendor-version-proof'));

    expect(saveSupplierAction).not.toHaveBeenCalled();
    expect(loadRevisionFields).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      status: 'picking', version: 1, revisionProof: 'exact-vendor-version-proof',
      values: { name: 'ספק בדיקה', categoryIds: ['type-a', 'type-b'], newCategory: '' },
    });
  });

  it('does not hand a proof to a picking state that had none that verifies', async () => {
    const result = await saveSupplierFormAction({ status: 'idle' }, pickForm('', 'unverified-proof'));

    expect(saveSupplierAction).not.toHaveBeenCalled();
    expect(result).toMatchObject({ status: 'picking', values: { categoryIds: ['type-a'], newCategory: 'סוג חדש' } });
    expect(result.revisionProof).toBeUndefined();
  });

  it('keeps the proof on a confirm_category state', async () => {
    saveSupplierAction.mockResolvedValue({ status: 'confirm_category', name: 'סוג חדש', values: submitted, version: 1 });

    const result = await saveSupplierFormAction({ status: 'idle' }, editForm('exact-vendor-version-proof'));

    expect(result).toMatchObject({ status: 'confirm_category', revisionProof: 'exact-vendor-version-proof' });
  });
});
