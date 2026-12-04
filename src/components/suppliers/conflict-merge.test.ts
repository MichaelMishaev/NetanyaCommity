import { describe, expect, it, vi } from 'vitest';
import type { Supplier, SupplierDetails, SupplierInput } from '@/server/contracts';
import type { SupplierFormState } from '@/server/suppliers/actions';
import { fieldsDifferingFromCurrent, mergeAfterConflict, mergeConflictState } from './conflict-merge';

// Synthetic data only.
const [typeA, typeB, typeC] = ['type-a', 'type-b', 'type-c'];
/** The new form fields as a visitor who touched none of them sends them. */
const untouched = { note: '', categoryIds: [typeA], newCategory: '', confirmedNewCategory: '' };
const loaded: SupplierDetails = { name: 'ספק בדיקה', address: 'רחוב המקור 1', phone: '09-1234567', note: null, categoryIds: [typeA] };
const typedAs = (changes: Partial<SupplierInput>): SupplierInput => ({
  name: loaded.name,
  address: loaded.address ?? '',
  phone: loaded.phone ?? '',
  editorName: '',
  ...untouched,
  ...changes,
});

describe('mergeAfterConflict', () => {
  it('FR-I1: keeps the field the visitor changed and takes the other save for the fields they left alone', () => {
    // A saved a new phone; B, who loaded the vendor before that, changed only the address.
    const current: SupplierDetails = { ...loaded, phone: '053-1234567' };
    const typed = typedAs({ address: 'רחוב של ב 5' });
    expect(mergeAfterConflict(loaded, typed, current)).toEqual({
      name: loaded.name,
      address: 'רחוב של ב 5',
      phone: '053-1234567',
      editorName: '',
      ...untouched,
    });
  });

  it('keeps the visitor’s value when both changed the same field', () => {
    const current: SupplierDetails = { ...loaded, address: 'רחוב של א 2' };
    expect(mergeAfterConflict(loaded, typedAs({ address: 'רחוב של ב 3' }), current).address).toBe('רחוב של ב 3');
  });

  it('keeps the editor name the visitor typed', () => {
    expect(mergeAfterConflict(loaded, typedAs({ editorName: 'דנה' }), loaded).editorName).toBe('דנה');
  });

  it('treats a field the visitor emptied as changed, so it stays empty', () => {
    const current: SupplierDetails = { ...loaded, address: 'רחוב של א 2' };
    expect(mergeAfterConflict(loaded, typedAs({ address: '' }), current).address).toBe('');
  });

  it('treats an empty field over a missing value as untouched, so a value added meanwhile appears', () => {
    const base: SupplierDetails = { ...loaded, phone: null };
    const current: SupplierDetails = { ...loaded, phone: '053-1234567' };
    expect(mergeAfterConflict(base, typedAs({ phone: '' }), current).phone).toBe('053-1234567');
  });

  it('shows a value removed meanwhile as empty when the visitor left the field alone', () => {
    const current: SupplierDetails = { ...loaded, address: null };
    expect(mergeAfterConflict(loaded, typedAs({}), current).address).toBe('');
  });

  it('counts only a change of meaning: spaces around a value and a phone typed another way are untouched', () => {
    const current: SupplierDetails = { ...loaded, name: 'ספק חדש', address: 'רחוב של א 2', phone: '053-1234567' };
    const typed = typedAs({ name: ` ${loaded.name} `, address: `${loaded.address ?? ''}  `, phone: '+972 9 123 4567' });
    expect(mergeAfterConflict(loaded, typed, current)).toEqual({
      name: 'ספק חדש',
      address: 'רחוב של א 2',
      phone: '053-1234567',
      editorName: '',
      ...untouched,
    });
  });

  it('keeps an invalid phone the visitor typed (validation reports it on the next save)', () => {
    const current: SupplierDetails = { ...loaded, phone: '053-1234567' };
    expect(mergeAfterConflict(loaded, typedAs({ phone: '12345' }), current).phone).toBe('12345');
  });
});

describe('fieldsDifferingFromCurrent', () => {
  it('lists the fields whose value differs from the stored one, in form order', () => {
    const current: SupplierDetails = { ...loaded, name: 'שם אחר', phone: '053-1234567' };
    expect(fieldsDifferingFromCurrent(typedAs({}), current)).toEqual(['name', 'phone']);
  });

  it('is empty when the form matches what is stored', () => {
    expect(fieldsDifferingFromCurrent(typedAs({}), loaded)).toEqual([]);
  });

  it('reads an empty field as equal to a missing value, and compares phones by number', () => {
    const current: SupplierDetails = { ...loaded, address: null };
    expect(fieldsDifferingFromCurrent(typedAs({ address: '', phone: '091234567' }), current)).toEqual([]);
  });

  it('ignores the editor name', () => {
    expect(fieldsDifferingFromCurrent(typedAs({ editorName: 'דנה' }), loaded)).toEqual([]);
  });
});

describe('mergeConflictState', () => {
  const current: Supplier = {
    id: '00000000-0000-4000-8000-000000000001',
    ...loaded,
    phone: '053-1234567',
    version: 2,
    updatedAt: new Date('2026-12-02T10:30:00Z'),
  };
  const conflict: SupplierFormState = { status: 'conflict', current, values: typedAs({ address: 'רחוב של ב 5' }) };
  const submitted = { id: current.id, version: '1' };

  it('merges a conflict with the values of the version the visitor submitted, and says it did', async () => {
    const loadBase = vi.fn(async () => loaded);
    const state = await mergeConflictState(conflict, submitted, loadBase);
    expect(loadBase).toHaveBeenCalledWith(current.id, 1);
    expect(state).toEqual({
      status: 'conflict',
      current,
      values: { name: loaded.name, address: 'רחוב של ב 5', phone: '053-1234567', editorName: '', ...untouched },
      merged: true,
    });
  });

  it('leaves the typed values as they are, marked not merged, when that version cannot be read', async () => {
    await expect(mergeConflictState(conflict, submitted, async () => null)).resolves.toEqual({ ...conflict, merged: false });
  });

  it('does not look anything up without an id or a usable version, and marks the conflict not merged', async () => {
    const loadBase = vi.fn(async () => loaded);
    for (const bad of [{ id: '', version: '1' }, { id: current.id, version: '' }, { id: current.id, version: 'x' }, { id: current.id, version: '1.5' }]) {
      await expect(mergeConflictState(conflict, bad, loadBase)).resolves.toEqual({ ...conflict, merged: false });
    }
    expect(loadBase).not.toHaveBeenCalled();
  });

  it('passes every other state through untouched', async () => {
    const loadBase = vi.fn(async () => loaded);
    const others: SupplierFormState[] = [
      { status: 'idle' },
      { status: 'invalid', errors: { phone: 'invalid_phone' }, values: typedAs({ phone: '12345' }), version: 1 },
      { status: 'duplicate', existingId: current.id, values: typedAs({}), version: 1 },
      { status: 'rate_limited', values: typedAs({}), version: 1 },
      { status: 'failed', values: typedAs({}), version: 1 },
    ];
    for (const state of others) await expect(mergeConflictState(state, submitted, loadBase)).resolves.toBe(state);
    expect(loadBase).not.toHaveBeenCalled();
  });
});

describe('conflict merge: note and types', () => {
  const stored: SupplierDetails = { ...loaded, note: 'הערה שנשמרה', categoryIds: [typeB, typeC] };

  it('takes the stored note and types when the visitor did not touch them', () => {
    const merged = mergeAfterConflict(loaded, typedAs({}), stored);
    expect(merged.note).toBe('הערה שנשמרה');
    expect([...merged.categoryIds].sort()).toEqual([typeB, typeC]);
  });

  it('keeps the visitor’s note and types when they changed them', () => {
    const merged = mergeAfterConflict(loaded, typedAs({ note: 'הערה שלי', categoryIds: [typeA, typeC] }), stored);
    expect(merged.note).toBe('הערה שלי');
    expect([...merged.categoryIds].sort()).toEqual([typeA, typeC]);
  });

  it('treats the same types in another order as untouched', () => {
    const base: SupplierDetails = { ...loaded, categoryIds: [typeA, typeB] };
    const current: SupplierDetails = { ...loaded, categoryIds: [typeC] };
    expect(mergeAfterConflict(base, typedAs({ categoryIds: [typeB, typeA] }), current).categoryIds).toEqual([typeC]);
  });

  it('treats the types as one field: it never mixes the visitor’s ticks with the stored ones', () => {
    const base: SupplierDetails = { ...loaded, categoryIds: [typeA] };
    const current: SupplierDetails = { ...loaded, categoryIds: [typeA, typeB] };
    expect(mergeAfterConflict(base, typedAs({ categoryIds: [typeC] }), current).categoryIds).toEqual([typeC]);
  });

  it('keeps a new type name and its confirmation as typed', () => {
    const merged = mergeAfterConflict(loaded, typedAs({ newCategory: 'סוג חדש', confirmedNewCategory: 'סוג חדש' }), stored);
    expect(merged).toMatchObject({ newCategory: 'סוג חדש', confirmedNewCategory: 'סוג חדש' });
  });

  it('reports a differing note and differing types', () => {
    const differing = fieldsDifferingFromCurrent(typedAs({}), stored);
    expect([...differing].sort()).toEqual(['categories', 'note']);
  });

  it('does not report the same types in another order', () => {
    const current: SupplierDetails = { ...loaded, categoryIds: [typeA, typeB] };
    expect(fieldsDifferingFromCurrent(typedAs({ categoryIds: [typeB, typeA] }), current)).toEqual([]);
  });
});
