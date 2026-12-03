'use client';

import { useActionState } from 'react';
import { Button, buttonVariants } from '@/components/common/Button';
import { admin } from '@/locales/he/admin';
import { replaceChairAction, type ReplaceChairState } from '@/server/admin/schools/actions';
import { schoolError } from './school-errors';
import { TextField } from './TextField';

const t = admin.schools;
const IDLE: ReplaceChairState = { status: 'idle' };

/**
 * Ends the current chairperson's term and records the new one from the same day, behind a second step.
 * `today` is the date in Israel, filled in and the latest allowed; `floor` the earliest, when there is one.
 */
export function ReplaceChairForm({
  schoolId,
  chairId,
  today,
  floor,
}: {
  schoolId: string;
  chairId: string;
  today: string;
  floor: string | null;
}) {
  const [state, action, pending] = useActionState(replaceChairAction, IDLE);
  const invalid = state.status === 'invalid' ? state : null;
  const values = invalid?.values ?? { fullName: '', positionTitle: t.defaultPosition, date: today };

  return (
    // A refusal keeps it open, so its errors show.
    <details open={invalid ? true : undefined}>
      <summary className={`${buttonVariants({ variant: 'gray' })} w-full cursor-pointer list-none`}>
        {t.replaceStep}
      </summary>
      <form action={action} noValidate className="grid gap-4 pt-3">
        <input type="hidden" name="schoolId" value={schoolId} />
        <input type="hidden" name="chairId" value={chairId} />
        <TextField
          label={t.newName}
          name="fullName"
          id="replace-fullName"
          defaultValue={values.fullName}
          autoComplete="off"
          error={schoolError(invalid?.errors.fullName)}
        />
        <TextField
          label={t.newPosition}
          name="positionTitle"
          id="replace-positionTitle"
          defaultValue={values.positionTitle}
          autoComplete="off"
          error={schoolError(invalid?.errors.positionTitle)}
        />
        <TextField
          label={t.replaceDate}
          name="date"
          id="replace-date"
          type="date"
          min={floor ?? undefined}
          max={today}
          defaultValue={values.date}
          error={schoolError(invalid?.errors.date)}
        />
        <Button type="submit" variant="primary" disabled={pending}>
          {t.replaceConfirm}
        </Button>
      </form>
    </details>
  );
}
