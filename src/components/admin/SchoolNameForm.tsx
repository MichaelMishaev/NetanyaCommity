'use client';

import { Dialog } from '@base-ui/react/dialog';
import { startTransition, useActionState, useRef, useState } from 'react';
import { Button, buttonVariants } from '@/components/common/Button';
import { Icon } from '@/components/common/Icon';
import { removeInvisible } from '@/lib/name-key';
import { admin } from '@/locales/he/admin';
import { LEADERSHIP_LIMITS, SCHOOL_LIMITS, SCHOOL_NAME_BATCH_LIMIT, type SchoolBatchEntry } from '@/server/contracts';
import { addSchoolsAction, renameSchoolAction, type SchoolNameBatchState, type SchoolNameState } from '@/server/admin/schools/actions';
import { schoolError } from './school-errors';
import { TextField } from './TextField';

const t = admin.schools;
const IDLE: SchoolNameState = { status: 'idle' };

/** Renames an existing school. Typed values stay when the server refuses them. */
export function SchoolNameForm({ school }: { school: { id: string; name: string } }) {
  const [state, action, pending] = useActionState(renameSchoolAction, IDLE);
  const invalid = state.status === 'invalid' ? state : null;
  const saved = school.name;

  return (
    // Keyed by the saved name: after a rename the field shows it as the server stored it.
    <form key={saved} action={action} noValidate className="grid gap-4">
      <input type="hidden" name="schoolId" value={school.id} />
      <TextField
        label={t.name}
        name="name"
        id="school-name"
        defaultValue={invalid ? invalid.values.name : saved}
        autoComplete="off"
        error={schoolError(invalid?.errors.name, SCHOOL_LIMITS.name)}
      />
      <Button type="submit" variant="primary" disabled={pending}>
        {t.saveName}
      </Button>
    </form>
  );
}

const SCHOOL_FIELDS = ['name', 'fullName', 'positionTitle'] as const;
const EMPTY_SCHOOL: SchoolBatchEntry = { name: '', fullName: '', positionTitle: '' };
const SCHOOL_LABELS = { name: t.name, fullName: t.schoolBatch.representative, positionTitle: admin.leadership.positionTitle };
const SCHOOL_BATCH_IDLE: SchoolNameBatchState = { status: 'idle' };

export function BulkSchoolNameForm({ academicYearId }: { academicYearId: string }) {
  const [state, action, pending] = useActionState(addSchoolsAction, SCHOOL_BATCH_IDLE);
  const invalid = state.status === 'invalid' ? state : null;
  const [rows, setRows] = useState(invalid?.values?.length ? invalid.values : [EMPTY_SCHOOL]);
  const [review, setReview] = useState<{ data: FormData; entries: SchoolBatchEntry[] } | null>(null);
  const saveButton = useRef<HTMLButtonElement>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const batch = t.schoolBatch;

  return (
    <>
      <form action={action} onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const entries = rows.map(({ name, fullName, positionTitle }) => ({
          name: removeInvisible(name).trim(), fullName: removeInvisible(fullName).trim(), positionTitle: removeInvisible(positionTitle).trim(),
        })).filter(({ name, fullName, positionTitle }) => name || fullName || positionTitle);
        if (entries.length > 1) {
          setReview({ data, entries });
          return;
        }
        startTransition(() => action(data));
      }} className="grid min-w-0 gap-3">
        <h2 className="text-section font-bold">{batch.title}</h2>
        <input type="hidden" name="academicYearId" value={academicYearId} />
        <p id="school-batch-hint" className="text-subhead text-label-2">{batch.hint}</p>
        {invalid && (
          <div id="school-batch-error" role="alert" className="grid gap-1.5 rounded-tile bg-bad-bg p-3 text-bad">
            <p>{batch[invalid.result.reason]}</p>
            {invalid.result.reason === 'invalid' && (
              <ul className="list-none">
                {invalid.result.errors.map(({ line, code, field }) => (
                  <li key={`${line}-${field ?? 'name'}`}>
                    {batch.lineError(line, `${SCHOOL_LABELS[field ?? 'name']}: ${schoolError(code, field ? LEADERSHIP_LIMITS[field] : SCHOOL_LIMITS.name)}`)}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        <div className="min-w-0 overflow-hidden rounded-tile border border-separator">
          <table role="table" aria-label={batch.title} aria-describedby="school-batch-hint" className="block w-full md:table md:table-fixed">
            <thead role="rowgroup" className="sr-only bg-fill text-subhead md:not-sr-only md:table-header-group">
              <tr role="row">{SCHOOL_FIELDS.map((field) => <th key={field} scope="col" className="p-2 text-start">{SCHOOL_LABELS[field]}</th>)}</tr>
            </thead>
            <tbody role="rowgroup" className="block md:table-row-group">
              {rows.map((row, index) => (
                <tr key={index} role="row" className="grid gap-3 border-t border-separator p-3 first:border-t-0 md:table-row md:p-0 md:first:border-t">
                  {SCHOOL_FIELDS.map((field) => {
                    const id = `school-batch-${index + 1}-${field}`;
                    const error = invalid?.result.reason === 'invalid' && invalid.result.errors.some(
                      (issue) => issue.line === index + 1 && (issue.field ?? 'name') === field,
                    );
                    return (
                      <td key={field} role="cell" className="grid min-w-0 gap-1 md:table-cell md:p-2">
                        <label htmlFor={id} className="text-subhead font-semibold md:hidden">{SCHOOL_LABELS[field]}</label>
                        <input
                          id={id}
                          name={field}
                          aria-label={t.bulk.rowField(SCHOOL_LABELS[field], index + 1)}
                          aria-invalid={error || undefined}
                          aria-describedby={error ? 'school-batch-error' : undefined}
                          autoComplete="off"
                          maxLength={field === 'name' ? SCHOOL_LIMITS.name : LEADERSHIP_LIMITS[field]}
                          placeholder={field === 'positionTitle' && academicYearId ? t.defaultPosition : undefined}
                          value={row[field]}
                          readOnly={pending || (field !== 'name' && !academicYearId)}
                          onChange={({ target: { value } }) => setRows((current) =>
                            current.map((entry, rowIndex) => rowIndex === index ? { ...entry, [field]: value } : entry),
                          )}
                          className="min-h-11 w-full min-w-0 rounded-tile bg-fill px-2 text-body"
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" disabled={pending || rows.length >= SCHOOL_NAME_BATCH_LIMIT}
            onClick={() => setRows((current) => [...current, EMPTY_SCHOOL])}>
            <Icon name="plus" />
            {batch.addRow}
          </Button>
          <Button ref={saveButton} type="submit" variant="primary" disabled={pending || invalid?.result.reason === 'stale_year'}>
            {batch.save}
          </Button>
        </div>
      </form>
      <Dialog.Root open={review !== null} onOpenChange={(open) => { if (!open) setReview(null); }}>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-50 bg-scrim" />
          <Dialog.Popup
            initialFocus={editButton}
            finalFocus={saveButton}
            className="fixed start-1/2 top-1/2 z-50 grid max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-phone -translate-x-1/2 -translate-y-1/2 grid-rows-[auto_auto_minmax(0,1fr)_auto] gap-3 rounded-card bg-card p-4 shadow-float rtl:translate-x-1/2"
          >
            <Dialog.Title className="text-section font-bold">{batch.reviewTitle}</Dialog.Title>
            <Dialog.Description className="text-subhead text-label-2">{batch.reviewDescription(review?.entries.length ?? 0)}</Dialog.Description>
            <ol className="list-none overflow-y-auto rounded-tile border border-separator divide-y divide-separator">
              {review?.entries.map((row, index) => (
                <li key={index} className="grid gap-1 px-3 py-2 wrap-anywhere">
                  <strong>{row.name || batch.unnamed}</strong>
                  {row.fullName && <span className="text-subhead text-label-2">{row.fullName} · {row.positionTitle || t.defaultPosition}</span>}
                </li>
              ))}
            </ol>
            <div className="flex flex-wrap gap-2">
              <Dialog.Close ref={editButton} className={buttonVariants({ variant: 'gray' })}>{batch.edit}</Dialog.Close>
              <Button variant="primary" disabled={pending} onClick={() => {
                if (!review) return;
                const { data } = review;
                setReview(null);
                startTransition(() => action(data));
              }}>{batch.confirm}</Button>
            </div>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
