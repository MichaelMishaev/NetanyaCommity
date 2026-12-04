'use client';

import { useActionState } from 'react';
import type { SupplierInput } from '@/server/contracts';
import type { VendorFormState } from './conflict-merge';
import { saveSupplierFormAction } from './form-action';
import { SupplierFormView, type SupplierFormViewProps } from './SupplierFormView';

type SupplierFormProps = {
  /** What the fields start with: empty to add, the saved values to edit. */
  initial: SupplierInput;
  /** Set when editing: the vendor's id and the version the form was opened on. */
  editing?: SupplierFormViewProps['editing'];
  /** Where "ביטול" goes. */
  cancelHref: string;
  categories: SupplierFormViewProps['categories'];
};

/**
 * Add or edit a vendor. A client component on `useActionState` with a Server Action, so it works without
 * JavaScript too: the form posts to the action and the page re-renders with the result. What it shows for each
 * result is `SupplierFormView`.
 */
export function SupplierForm({ initial, editing, cancelHref, categories }: SupplierFormProps) {
  const [state, formAction, pending] = useActionState<VendorFormState, FormData>(saveSupplierFormAction, {
    status: 'idle',
  });
  return (
    <SupplierFormView
      state={state}
      pending={pending}
      action={formAction}
      initial={initial}
      editing={editing}
      cancelHref={cancelHref}
      categories={categories}
    />
  );
}
