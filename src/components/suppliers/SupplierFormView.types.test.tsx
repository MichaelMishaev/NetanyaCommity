import { render, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { SupplierCategory, SupplierInput } from '@/server/contracts';
import type { VendorFormState } from './conflict-merge';
import { SupplierFormView } from './SupplierFormView';

// Synthetic data only.
const categories: SupplierCategory[] = [
  { id: 't1', name: 'הגברה', icon: 'speaker', hue: 'amber' },
  { id: 't2', name: 'אוכל וקייטרינג', icon: 'utensils', hue: 'amber' },
];
const values: SupplierInput = {
  name: 'ספק בדיקה', address: '', phone: '', note: '', editorName: '',
  categoryIds: ['t1'], newCategory: '', confirmedNewCategory: '',
};
const empty = { ...values, name: '', categoryIds: [] };

function view(state: VendorFormState) {
  return within(
    render(
      <SupplierFormView state={state} pending={false} action={() => {}} initial={empty} categories={categories} cancelHref="/suppliers" />,
    ).container,
  );
}
const ticked = (v: ReturnType<typeof view>, name: string) => (v.getByRole('checkbox', { name }) as HTMLInputElement).checked;

describe('SupplierFormView: types', () => {
  it('offers every type as a tick, the note field and a field for a new type', () => {
    const v = view({ status: 'idle' });
    expect(ticked(v, 'הגברה')).toBe(false);
    expect(v.getByLabelText('מה הספק נותן (לא חובה)').getAttribute('maxlength')).toBe('140');
    expect(v.getByLabelText('שם הסוג החדש').getAttribute('name')).toBe('newCategory');
  });

  it('keeps the ticks after an error and says what is missing', () => {
    const v = view({ status: 'invalid', errors: { categories: 'too_many' }, values, version: null });
    expect(ticked(v, 'הגברה')).toBe(true);
    expect(v.getByText('אפשר לבחור עד 5 סוגים')).toBeTruthy();
  });

  it('shows the picked type as ticked', () => {
    expect(ticked(view({ status: 'picking', values, version: null }), 'הגברה')).toBe(true);
  });

  it('asks before creating a type: similar ones first, each button naming what it does', () => {
    const v = view({
      status: 'confirm_category', name: 'קייטרינג בשרי',
      values: { ...values, newCategory: 'קייטרינג בשרי' }, version: null,
    });
    const dialog = within(v.getByRole('alertdialog', { name: 'בטוחים שהסוג לא קיים?' }));
    const picks = dialog.getAllByRole('button').filter((b) => b.getAttribute('name') === 'pickCategory');
    expect(picks.map((b) => b.getAttribute('value'))).toEqual(['t2', 't1', '']);
    expect(picks[0]?.textContent).toContain('דומה');
    const yes = dialog.getByRole('button', { name: 'כן, זה סוג חדש' });
    expect([yes.getAttribute('name'), yes.getAttribute('value'), yes.getAttribute('type')]).toEqual([
      'confirmedNewCategory', 'קייטרינג בשרי', 'submit',
    ]);
    const main = v.getByRole('button', { name: 'הוספת הספק' });
    expect(main.compareDocumentPosition(yes) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
