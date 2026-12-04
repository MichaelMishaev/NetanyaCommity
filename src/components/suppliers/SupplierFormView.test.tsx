import { render, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Supplier, SupplierInput } from '@/server/contracts';
import type { SupplierFormState } from '@/server/suppliers/actions';
import type { VendorFormState } from './conflict-merge';
import { SupplierFormView } from './SupplierFormView';

// Synthetic data only.
const noTypes = { note: '', categoryIds: [], newCategory: '', confirmedNewCategory: '' };
const empty: SupplierInput = { name: '', address: '', phone: '', editorName: '', ...noTypes };
const loaded: SupplierInput = { name: 'ספק בדיקה', address: 'רחוב המקור 1', phone: '09-1234567', editorName: '', ...noTypes };
const editing = { id: '00000000-0000-4000-8000-000000000001', version: 1 };
const noop = () => {};

function renderForm(state: VendorFormState, mode: 'new' | 'edit' = 'edit') {
  return render(
    <SupplierFormView
      state={state}
      pending={false}
      action={noop}
      initial={mode === 'new' ? empty : loaded}
      editing={mode === 'new' ? undefined : editing}
      cancelHref="/suppliers"
    />,
  );
}

/** The texts an input's `aria-describedby` points at, in order. */
function descriptions(input: HTMLElement): string[] {
  return (input.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .filter(Boolean)
    .map((id) => document.getElementById(id)?.textContent ?? `missing #${id}`);
}

describe('SupplierFormView: labels, hints and buttons', () => {
  it('names the vendor’s fields apart from the visitor’s own name, and marks the optional ones', () => {
    const view = within(renderForm({ status: 'idle' }, 'new').container);
    for (const label of ['שם הספק', 'כתובת (לא חובה)', 'טלפון (לא חובה)', 'השם שלך (לא חובה)']) {
      expect(view.getByLabelText(label)).toBeTruthy();
    }
  });

  it('says that only admins can see the visitor’s name and links the hint to its field', () => {
    const view = within(renderForm({ status: 'idle' }, 'new').container);
    expect(descriptions(view.getByLabelText('השם שלך (לא חובה)'))).toEqual([
      'יוצג למנהלים בלבד בהיסטוריית השינויים. אפשר להשאיר ריק או לכתוב שם פרטי בלבד.',
    ]);
  });

  it('says above the buttons that the change goes live and stays in the history', () => {
    const view = within(renderForm({ status: 'idle' }, 'new').container);
    const note = view.getByText('השינוי יופיע מיד באתר ויישמר בהיסטוריה.');
    const submit = view.getByRole('button', { name: 'הוספת הספק' });
    expect(note.compareDocumentPosition(submit) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('keeps each sample phone number whole and left-to-right, with sample numbers only', () => {
    const view = within(renderForm({ status: 'idle' }, 'new').container);
    const phone = view.getByLabelText('טלפון (לא חובה)');
    expect(descriptions(phone)).toEqual(['לדוגמה 09-1234567 או 053-1234567']);
    const samples = [...document.querySelectorAll('bdi')].filter((el) => /\d/.test(el.textContent ?? ''));
    expect(samples.map((el) => el.textContent)).toEqual(['09-1234567', '053-1234567']);
    for (const sample of samples) {
      expect(sample.getAttribute('dir')).toBe('ltr');
      expect(sample.className).toContain('whitespace-nowrap');
    }
  });

  it('labels the buttons by what they do: add on a new vendor, save the changes on an edit', () => {
    const fresh = within(renderForm({ status: 'idle' }, 'new').container);
    expect(fresh.getByRole('button', { name: 'הוספת הספק' })).toBeTruthy();
    expect(fresh.getByRole('link', { name: 'ביטול' }).getAttribute('href')).toBe('/suppliers');
  });

  it('carries the id and version only when editing', () => {
    const fresh = renderForm({ status: 'idle' }, 'new').container;
    expect(fresh.querySelector('input[name="id"]')).toBeNull();
    expect(fresh.querySelector('input[name="version"]')).toBeNull();
  });

  it('gives inputs a visible edge (gray, at least 3:1), not the hairline colour', () => {
    const view = within(renderForm({ status: 'idle' }, 'new').container);
    const input = view.getByLabelText('שם הספק');
    expect(input.className).toContain('border-gray');
    expect(input.className).not.toContain('border-separator');
  });
});

describe('SupplierFormView: edit and errors', () => {
  it('saves the changes of an edit, from the version it was opened on', () => {
    const { container } = renderForm({ status: 'idle' });
    expect(within(container).getByRole('button', { name: 'שמירת השינויים' })).toBeTruthy();
    expect(container.querySelector<HTMLInputElement>('input[name="version"]')?.value).toBe('1');
    expect(container.querySelector<HTMLInputElement>('input[name="id"]')?.value).toBe(editing.id);
  });

  it('shows a short phone error under the field, with the hint still linked', () => {
    const state: SupplierFormState = { status: 'invalid', errors: { phone: 'invalid_phone' }, values: { ...loaded, phone: '12345' }, version: 1 };
    const view = within(renderForm(state).container);
    const phone = view.getByLabelText('טלפון (לא חובה)');
    expect(phone.getAttribute('aria-invalid')).toBe('true');
    expect(descriptions(phone)).toEqual(['לדוגמה 09-1234567 או 053-1234567', 'מספר הטלפון לא תקין']);
  });
});

describe('SupplierFormView: after a conflict (FR-I1)', () => {
  const current: Supplier = {
    id: editing.id,
    name: loaded.name,
    address: 'רחוב של א 2',
    phone: '053-1234567',
    note: null,
    categoryIds: [],
    version: 3,
    updatedAt: new Date('2026-12-02T10:30:00Z'),
  };
  // As the action returns it: untouched fields already carry the stored values; the address is the visitor's.
  const conflict: VendorFormState = {
    status: 'conflict',
    current,
    values: { name: loaded.name, address: 'רחוב של ב 5', phone: '053-1234567', editorName: '', ...noTypes },
    merged: true,
  };

  it('says what happened and offers "שמירה בכל זאת", saving on top of the version stored now', () => {
    const { container } = renderForm(conflict);
    const view = within(container);
    const alert = view.getByRole('alert');
    expect(alert.textContent).toContain('מישהו אחר שמר שינוי בזמן שערכת');
    expect(alert.textContent).toContain('השדות שלא שינית עודכנו לערכים השמורים עכשיו');
    expect(view.getByRole('button', { name: 'שמירה בכל זאת' })).toBeTruthy();
    expect(container.querySelector<HTMLInputElement>('input[name="version"]')?.value).toBe('3');
  });

  it('does not claim the untouched fields were updated when the merge could not be done', () => {
    const alert = within(renderForm({ ...conflict, merged: false }).container).getByRole('alert');
    expect(alert.textContent).toContain('מישהו אחר שמר שינוי בזמן שערכת');
    expect(alert.textContent).toContain('שדה שבו הערך שלך שונה מהשמור מסומן, והערך השמור כתוב מתחתיו.');
    expect(alert.textContent).not.toContain('עודכנו');
  });

  it('fills the form with the merged values', () => {
    const view = within(renderForm(conflict).container);
    expect((view.getByLabelText('שם הספק') as HTMLInputElement).value).toBe(loaded.name);
    expect((view.getByLabelText('כתובת (לא חובה)') as HTMLInputElement).value).toBe('רחוב של ב 5');
    expect((view.getByLabelText('טלפון (לא חובה)') as HTMLInputElement).value).toBe('053-1234567');
  });

  it('marks only the field that differs from the stored value, with words, the stored value and an icon', () => {
    const view = within(renderForm(conflict).container);
    const address = view.getByLabelText('כתובת (לא חובה)');
    const [note] = descriptions(address);
    expect(note).toBe('שונה מהערך השמור: רחוב של א 2');
    const noteElement = document.getElementById((address.getAttribute('aria-describedby') ?? '').split(' ')[0] ?? '');
    expect(noteElement?.querySelector('svg')).not.toBeNull();

    expect(descriptions(view.getByLabelText('שם הספק'))).toEqual([]);
    expect(descriptions(view.getByLabelText('טלפון (לא חובה)'))).toEqual(['לדוגמה 09-1234567 או 053-1234567']);
  });

  it('writes a stored value that is missing in words, and a stored phone left-to-right', () => {
    const state: VendorFormState = {
      status: 'conflict',
      current: { ...current, address: null },
      values: { ...loaded, phone: '09-7654321' },
      merged: true,
    };
    const view = within(renderForm(state).container);
    expect(descriptions(view.getByLabelText('כתובת (לא חובה)'))).toEqual(['שונה מהערך השמור: לא צוינה כתובת']);
    const phoneNotes = descriptions(view.getByLabelText('טלפון (לא חובה)'));
    expect(phoneNotes).toContain('שונה מהערך השמור: 053-1234567');
    const stored = [...document.querySelectorAll('bdi')].find((el) => el.textContent === '053-1234567');
    expect(stored?.getAttribute('dir')).toBe('ltr');
  });
});
