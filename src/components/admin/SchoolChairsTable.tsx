'use client';

import { Fragment, startTransition, useActionState, useState } from 'react';
import { Button } from '@/components/common/Button';
import { admin } from '@/locales/he/admin';
import { addSchoolChairsAction, type SchoolChairBatchState } from '@/server/admin/schools/actions';
import { LEADERSHIP_LIMITS, SCHOOL_CHAIR_BATCH_LIMIT, type SchoolChairEntry } from '@/server/contracts';

const t = admin.schools;
const bulk = t.bulk;
const labels = { schoolId: t.name, fullName: admin.leadership.fullName, positionTitle: admin.leadership.positionTitle };
const EMPTY_ROW: SchoolChairEntry = { schoolId: '', fullName: '', positionTitle: t.defaultPosition };
const IDLE: SchoolChairBatchState = { status: 'idle' };
const inputClass = 'min-h-11 w-full min-w-0 rounded-tile bg-fill px-2 text-body';

export function SchoolChairsTable({ academicYearId, schools }: {
  academicYearId: string;
  schools: { id: string; name: string }[];
}) {
  const [state, action, pending] = useActionState(addSchoolChairsAction, IDLE);
  const [rows, setRows] = useState(state.status === 'invalid' && state.values?.length ? state.values : [EMPTY_ROW, EMPTY_ROW]);
  const result = state.status === 'invalid' ? state.result : null;

  function updateRow(index: number, field: keyof SchoolChairEntry, value: string) {
    setRows((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, [field]: value } : row));
  }

  return (
    <form
      action={action}
      onSubmit={(event) => {
        // React's form action reset clears the selected schools after validation fails.
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => action(data));
      }}
      className="grid gap-4"
    >
      <input type="hidden" name="academicYearId" value={academicYearId} />
      <p id="batch-instructions" className="text-subhead text-label-2">{bulk.intro}</p>
      {result && <p role="alert" className="rounded-tile bg-bad-bg p-3 text-bad">{bulk.batchErrors[result.reason]}</p>}
      <fieldset disabled={pending} className="grid min-w-0 gap-4">
        <div role="region" aria-label={bulk.title} tabIndex={0} className="min-w-0 overflow-x-auto rounded-tile border border-separator">
          <table aria-label={bulk.title} aria-describedby="batch-instructions" className="w-full min-w-[33rem] table-fixed text-start">
            <thead className="bg-fill text-subhead">
              <tr>{Object.values(labels).map((label) => <th key={label} scope="col" className="p-2 text-start">{label}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((row, index) => {
                const error = result?.reason === 'invalid' ? result.errors[index] : undefined;
                const errorId = `chair-batch-error-${index}`;
                const invalidField = error?.startsWith('name_') ? 'fullName' : error?.startsWith('position_') ? 'positionTitle' : 'schoolId';
                const fieldProps = (field: keyof SchoolChairEntry) => ({
                  name: field,
                  'aria-label': bulk.rowField(labels[field], index + 1),
                  'aria-invalid': error && invalidField === field ? true as const : undefined,
                  'aria-describedby': error && invalidField === field ? errorId : undefined,
                  value: row[field],
                  className: inputClass,
                });

                return (
                  <Fragment key={index}>
                    <tr className="border-t border-separator">
                      <td className="p-2">
                        <select {...fieldProps('schoolId')} onChange={(event) => updateRow(index, 'schoolId', event.target.value)}>
                          <option value="">{bulk.select}</option>
                          {row.schoolId && !schools.some((school) => school.id === row.schoolId) && (
                            <option value={row.schoolId}>{bulk.unavailable}</option>
                          )}
                          {schools.map((school) => <option key={school.id} value={school.id}>{school.name}</option>)}
                        </select>
                      </td>
                      {(['fullName', 'positionTitle'] as const).map((field) => (
                        <td key={field} className="p-2">
                          <input {...fieldProps(field)} autoComplete="off" maxLength={LEADERSHIP_LIMITS[field]}
                            onChange={(event) => updateRow(index, field, event.target.value)} />
                        </td>
                      ))}
                    </tr>
                    {error && <tr><td id={errorId} colSpan={3} className="px-2 pb-2 text-subhead text-bad">{bulk.rowErrors[error]}</td></tr>}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" disabled={rows.length >= SCHOOL_CHAIR_BATCH_LIMIT} onClick={() => setRows([...rows, EMPTY_ROW])}>
            {bulk.addRow}
          </Button>
          <Button type="submit" variant="primary" disabled={pending || result?.reason === 'stale_year'}>{bulk.save}</Button>
        </div>
      </fieldset>
    </form>
  );
}
