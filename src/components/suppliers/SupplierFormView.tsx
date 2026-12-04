'use client';

import Link from 'next/link';
import { useEffect, useRef, type ComponentProps, type ReactNode } from 'react';
import { Button, LinkButton } from '@/components/common/Button';
import { Card } from '@/components/common/Card';
import { Icon } from '@/components/common/Icon';
import { cn } from '@/lib/utils';
import { common } from '@/locales/he/common';
import { suppliers as t } from '@/locales/he/suppliers';
import {
  SUPPLIER_LIMITS,
  type FieldErrorCode,
  type FieldErrors,
  type SupplierField,
  type SupplierCategory,
  type SupplierInput,
} from '@/server/contracts';
import { fieldsDifferingFromCurrent, type ConflictField, type VendorFormState } from './conflict-merge';
import { NewTypeConfirm } from './NewTypeConfirm';
import { TypePicker } from './TypePicker';

type FormField = 'name' | 'address' | 'phone' | 'note' | 'editorName';
const FIELD_ORDER = ['name', 'address', 'phone', 'note', 'categories', 'newCategory', 'editorName'] as const;

export type SupplierFormViewProps = {
  /** The last save's result (`idle` before the first). */
  state: VendorFormState;
  pending: boolean;
  /** The form action from `useActionState`. */
  action: (formData: FormData) => void;
  /** What the fields start with: empty to add, the saved values to edit. */
  initial: SupplierInput;
  /** Set when editing: the vendor's id and the version the form was opened on. */
  editing?: { id: string; version: number; revisionProof?: string } | undefined;
  /** Where "ביטול" goes. */
  cancelHref: string;
  /** The types the visitor can tick. */
  categories?: SupplierCategory[] | undefined;
};

function typeError(code: FieldErrorCode): string {
  if (code === 'required') return t.types.required;
  return code === 'too_many' ? t.types.tooMany : t.types.unknown;
}

function errorMessage(field: FormField, code: FieldErrorCode): string {
  switch (code) {
    case 'too_long':
      return t.form.errors.tooLong(SUPPLIER_LIMITS[field]);
    case 'invalid_phone':
      return t.form.errors.invalidPhone;
    default:
      return t.form.errors.required;
  }
}

function fieldErrors(state: VendorFormState): FieldErrors {
  return state.status === 'invalid' ? state.errors : {};
}

/** A sample number, kept whole and left-to-right inside the Hebrew hint (UX-S4). */
function Sample({ children }: { children: string }) {
  return (
    <bdi dir="ltr" className="whitespace-nowrap">
      {children}
    </bdi>
  );
}

const PHONE_HINT = (
  <>
    {t.form.phoneHint.lead}
    {' '}
    <Sample>{t.form.phoneHint.landline}</Sample>
    {' '}
    {t.form.phoneHint.or}
    {' '}
    <Sample>{t.form.phoneHint.mobile}</Sample>
  </>
);

/** The stored value shown under a field that differs from it; a missing one in words, a phone left-to-right. */
function StoredValue({ field, value }: { field: SupplierField; value: string | null }) {
  if (value === null) {
    return field === 'phone' ? t.list.noPhone : field === 'address' ? t.list.noAddress : t.form.noValue;
  }
  return field === 'phone' ? <bdi dir="ltr">{value}</bdi> : <bdi>{value}</bdi>;
}

/**
 * The vendor form as the visitor sees it, for a given save result. Errors sit under their field and focus moves
 * to the first invalid one; what the visitor typed is kept on every error. After a conflict the fields hold the
 * merged values (FR-I1, done by the action; if it fell back, what was typed, and the alert says only what is
 * true), and each field whose value differs from the stored one is marked with an icon and the stored value in
 * words, linked to the field, never by colour alone.
 */
export function SupplierFormView({
  state, pending, action, initial, editing, cancelHref, categories = [],
}: SupplierFormViewProps) {
  const formRef = useRef<HTMLFormElement>(null);

  const values = state.status === 'idle' ? initial : state.values;
  const errors = fieldErrors(state);
  const conflict = state.status === 'conflict' ? state : null;
  // The version the visitor started from: the one the last attempt submitted, or the current one after a
  // conflict. Never re-read from the database on a re-render, or a save could overwrite someone's edit.
  const stateVersion = state.status === 'idle' || state.status === 'conflict' ? null : state.version;
  const version = conflict ? conflict.current.version : (stateVersion ?? editing?.version);
  const proof = state.revisionProof ?? (version === editing?.version ? editing?.revisionProof : undefined);
  const differing: readonly ConflictField[] = conflict ? fieldsDifferingFromCurrent(conflict.values, conflict.current) : [];
  const storedTypes = conflict
    ? categories.filter((category) => conflict.current.categoryIds.includes(category.id)).map((c) => c.name).join(', ')
    : '';

  useEffect(() => {
    if (state.status !== 'invalid' && state.status !== 'duplicate') return;
    const first = state.status === 'duplicate' ? 'name' : FIELD_ORDER.find((field) => state.errors[field] !== undefined);
    const name = first === 'categories' ? 'categoryIds' : first;
    if (name) formRef.current?.querySelector<HTMLInputElement>(`[name="${name}"]`)?.focus();
  }, [state]);

  const conflictNote = (field: SupplierField): ReactNode =>
    conflict && differing.includes(field) ? (
      <>
        {t.form.conflictField} <StoredValue field={field} value={conflict.current[field]} />
      </>
    ) : null;

  const nameError: ReactNode =
    state.status === 'duplicate' ? (
      <>
        {t.form.duplicate}
        {state.existingId !== null && (
          <>
            {' '}
            <Link href={`/suppliers/${state.existingId}`} className="font-semibold underline">
              {t.form.duplicateLink}
            </Link>
          </>
        )}
      </>
    ) : errors.name ? (
      errorMessage('name', errors.name)
    ) : null;

  const submitLabel = pending
    ? t.form.saving
    : conflict
      ? t.form.submitAnyway
      : editing
        ? t.form.submitEdit
        : t.form.submitNew;

  return (
    <form ref={formRef} action={action} noValidate className="grid gap-4">
      {state.status === 'failed' && (
        <p role="alert" className="rounded-tile bg-bad-bg px-4 py-3 text-subhead font-semibold text-bad">
          {t.form.failed} {common.states.errorText}
        </p>
      )}
      {state.status === 'rate_limited' && (
        <p role="alert" className="rounded-tile bg-warn-bg px-4 py-3 text-subhead font-semibold text-warn">
          {t.form.rateLimited}
        </p>
      )}
      {conflict && (
        <div role="alert" className="grid gap-1 rounded-tile bg-warn-bg px-4 py-3 text-warn">
          <p className="flex items-start gap-2 text-subhead font-semibold">
            <Icon name="alert" className="mt-[0.1em]" />
            {t.form.conflict}
          </p>
          <p className="text-subhead leading-normal">
            {/* Only a done merge updated the untouched fields; after a fallback the form holds what was typed. */}
            {conflict.merged && <>{t.form.conflictMerged} </>}
            {t.form.conflictMarked}
          </p>
        </div>
      )}

      <Card className="grid gap-4 p-4">
        {editing && <input type="hidden" name="id" value={editing.id} />}
        {version !== undefined && <input type="hidden" name="version" value={version} />}
        {proof && <input type="hidden" name="revisionProof" value={proof} />}

        <TextField
          name="name"
          label={t.form.labels.name}
          defaultValue={values.name}
          error={nameError}
          conflictNote={conflictNote('name')}
          autoComplete="off"
          ariaRequired
        />
        <TextField
          name="address"
          label={t.form.labels.address}
          defaultValue={values.address}
          error={errors.address ? errorMessage('address', errors.address) : null}
          conflictNote={conflictNote('address')}
          autoComplete="off"
        />
        <TextField
          name="phone"
          label={t.form.labels.phone}
          defaultValue={values.phone}
          error={errors.phone ? errorMessage('phone', errors.phone) : null}
          conflictNote={conflictNote('phone')}
          hint={PHONE_HINT}
          type="tel"
          inputMode="tel"
          autoComplete="off"
          dir="ltr"
        />
        <TextField
          name="note"
          label={t.form.labels.note}
          defaultValue={values.note}
          error={errors.note ? errorMessage('note', errors.note) : null}
          conflictNote={conflictNote('note')}
          hint={t.form.noteHint}
          maxLength={SUPPLIER_LIMITS.note}
          autoComplete="off"
        />
        <TypePicker
          categories={categories}
          selected={values.categoryIds}
          newName={values.newCategory}
          error={errors.categories ? typeError(errors.categories) : null}
          newNameError={
            errors.newCategory === 'too_long'
              ? t.form.errors.tooLong(SUPPLIER_LIMITS.category)
              : errors.newCategory
                ? t.types.unknown
                : null
          }
          conflictNote={
            conflict && differing.includes('categories') ? (
              <>
                {t.form.conflictField} {storedTypes || t.form.noValue}
              </>
            ) : null
          }
        />
        <TextField
          name="editorName"
          label={t.form.labels.editorName}
          defaultValue={values.editorName}
          error={errors.editorName ? errorMessage('editorName', errors.editorName) : null}
          hint={t.form.editorNameHint}
          autoComplete="off"
        />

        {/* Honeypot: people never see or reach it; bots fill it and the action drops the save. */}
        <div aria-hidden="true" className="sr-only">
          <label>
            {t.form.honeypot}
            <input type="text" name="website" tabIndex={-1} autoComplete="off" defaultValue="" />
          </label>
        </div>
      </Card>

      <div className="grid gap-3">
        <p className="px-1 text-footnote text-label-3">{t.form.liveNote}</p>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" variant="primary" disabled={pending} className="grow md:grow-0">
            {submitLabel}
          </Button>
          <LinkButton href={cancelHref} variant="gray">
            {t.form.cancel}
          </LinkButton>
        </div>
      </div>
      {state.status === 'confirm_category' && <NewTypeConfirm name={state.name} categories={categories} />}
    </form>
  );
}

type TextFieldProps = {
  name: FormField;
  label: string;
  error: ReactNode;
  hint?: ReactNode;
  /** After a conflict: this field differs from the stored value (an icon, the words and the stored value). */
  conflictNote?: ReactNode;
  ariaRequired?: boolean;
} & Omit<ComponentProps<'input'>, 'name' | 'id' | 'className' | 'aria-describedby' | 'aria-invalid'>;

/**
 * A labelled input with its hint, conflict note and error linked by `aria-describedby`, in that order. 17px
 * text, 48px tall, with a `gray` edge (3.3:1 on the card; UX-S5).
 */
function TextField({ name, label, error, hint, conflictNote, ariaRequired, ...input }: TextFieldProps) {
  const id = `field-${name}`;
  const hasHint = hint !== undefined && hint !== null;
  const hasNote = conflictNote !== undefined && conflictNote !== null;
  const describedBy = [hasHint ? `${id}-hint` : null, hasNote ? `${id}-conflict` : null, error ? `${id}-error` : null]
    .filter(Boolean)
    .join(' ');
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-subhead font-semibold">
        {label}
      </label>
      <input
        {...input}
        id={id}
        name={name}
        type={input.type ?? 'text'}
        aria-required={ariaRequired || undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        className={cn(
          'min-h-12 w-full rounded-tile border bg-fill-2 px-3.5 text-body text-label',
          error ? 'border-bad' : hasNote ? 'border-warn' : 'border-gray',
        )}
      />
      {hasHint && (
        <p id={`${id}-hint`} className="text-footnote text-label-3">
          {hint}
        </p>
      )}
      {hasNote && (
        <p id={`${id}-conflict`} className="flex items-start gap-1.5 text-subhead leading-normal font-semibold text-warn">
          <Icon name="alert" className="mt-[0.15em] size-[1.1em]" />
          <span className="min-w-0">{conflictNote}</span>
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-subhead leading-normal font-semibold text-bad">
          {error}
        </p>
      )}
    </div>
  );
}
