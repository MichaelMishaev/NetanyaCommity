import { describe, expect, it } from 'vitest';
import { applyPick, readSupplierForm } from './read-form';

// Synthetic data only.

function formData(fields: Record<string, string>, categoryIds: string[] = []): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  for (const id of categoryIds) data.append('categoryIds', id);
  return data;
}

const fields = {
  id: '00000000-0000-4000-8000-000000000001',
  version: '3',
  name: 'ספק בדיקה',
  address: 'רחוב הבדיקה 1',
  phone: '09-1234567',
  note: 'הערה לבדיקה',
  editorName: 'עורכת בדיקה',
  newCategory: 'סוג חדש',
  confirmedNewCategory: '',
  website: '',
};

const values = {
  name: fields.name,
  address: fields.address,
  phone: fields.phone,
  note: fields.note,
  editorName: fields.editorName,
  categoryIds: ['type-a'],
  newCategory: 'סוג חדש',
  confirmedNewCategory: '',
};

describe('readSupplierForm', () => {
  it('collects several categoryIds and every other field as typed', () => {
    expect(readSupplierForm(formData(fields, ['type-a', 'type-b']))).toEqual({ ...fields, categoryIds: ['type-a', 'type-b'] });
  });

  it('reads missing fields as empty text and no ticks as an empty list', () => {
    expect(readSupplierForm(new FormData())).toEqual({
      id: '', version: '', name: '', address: '', phone: '', note: '', editorName: '',
      newCategory: '', confirmedNewCategory: '', website: '', categoryIds: [],
    });
  });

  it('carries the confirmation the visitor submitted', () => {
    expect(readSupplierForm(formData({ ...fields, confirmedNewCategory: 'סוג חדש' })).confirmedNewCategory).toBe('סוג חדש');
  });
});

describe('applyPick', () => {
  it('is null on a normal submit', () => {
    expect(applyPick(formData(fields, ['type-a']))).toBeNull();
  });

  it('adds the picked type and clears the new name', () => {
    expect(applyPick(formData({ ...fields, pickCategory: 'type-b' }, ['type-a']))).toEqual({
      values: { ...values, categoryIds: ['type-a', 'type-b'], newCategory: '' },
      version: 3,
    });
  });

  it('keeps the values when the picked value is empty', () => {
    expect(applyPick(formData({ ...fields, pickCategory: '' }, ['type-a']))).toEqual({ values, version: 3 });
  });

  it('has no version on a new vendor', () => {
    expect(applyPick(formData({ ...fields, id: '', version: '', pickCategory: '' }, ['type-a']))).toEqual({ values, version: null });
  });
});
