'use client';

import { useActionState } from 'react';
import { Button, buttonVariants } from '@/components/common/Button';
import { admin } from '@/locales/he/admin';
import { endChairAction, type EndChairState } from '@/server/admin/schools/actions';
import { schoolError } from './school-errors';
import { TextField } from './TextField';

const t = admin.schools;
const IDLE: EndChairState = { status: 'idle' };

/** Ends the chairperson's term from a date, behind a second step that names them. */
export function EndChairForm({
  schoolId,
  chairId,
  name,
  today,
  floor,
}: {
  schoolId: string;
  chairId: string;
  name: string;
  today: string;
  floor: string | null;
}) {
  const [state, action, pending] = useActionState(endChairAction, IDLE);
  const invalid = state.status === 'invalid' ? state : null;

  return (
    // A refusal keeps it open, so its error shows.
    <details open={invalid ? true : undefined}>
      <summary className={`${buttonVariants({ variant: 'gray' })} w-full cursor-pointer list-none`}>
        {admin.leadership.endTitle}
      </summary>
      <form action={action} noValidate className="grid gap-4 pt-3">
        <input type="hidden" name="schoolId" value={schoolId} />
        <input type="hidden" name="chairId" value={chairId} />
        <TextField
          label={admin.leadership.endDate}
          name="date"
          id="end-date"
          type="date"
          min={floor ?? undefined}
          max={today}
          defaultValue={invalid ? invalid.values.date : today}
          error={schoolError(invalid?.errors.date)}
        />
        <p className="text-subhead wrap-anywhere">{t.endWarning(name)}</p>
        <Button type="submit" variant="primary" disabled={pending}>
          {admin.leadership.endConfirm}
        </Button>
      </form>
    </details>
  );
}
