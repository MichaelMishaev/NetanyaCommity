'use client';

import { useActionState } from 'react';
import { Button, buttonVariants } from '@/components/common/Button';
import { admin } from '@/locales/he/admin';
import { endMemberAction, type EndFormState } from '@/server/admin/leadership/actions';
import { memberError } from './member-errors';
import { TextField } from './TextField';

const t = admin.leadership;
const IDLE: EndFormState = { status: 'idle' };

/**
 * Marks a member as former from a date, after a second step that names them (it also works without JavaScript).
 * `today` is the date in Israel, filled in and the latest allowed; `floor` the earliest, when there is one.
 */
export function EndMemberForm({
  membershipId,
  name,
  today,
  floor,
}: {
  membershipId: string;
  name: string;
  today: string;
  floor: string | null;
}) {
  const [state, action, pending] = useActionState(endMemberAction, IDLE);
  const invalid = state.status === 'invalid' ? state : null;

  return (
    <form action={action} noValidate className="grid gap-4">
      <input type="hidden" name="membershipId" value={membershipId} />
      <TextField
        label={t.endDate}
        name="endDate"
        type="date"
        min={floor ?? undefined}
        max={today}
        defaultValue={invalid ? invalid.endDate : today}
        error={memberError(invalid?.errors.endDate)}
      />
      <details className="grid">
        <summary className={`${buttonVariants({ variant: 'gray' })} w-full cursor-pointer list-none`}>{t.endStep}</summary>
        <div className="grid gap-3 pt-3">
          <p className="text-subhead">{t.endWarning(name)}</p>
          <Button type="submit" variant="primary" disabled={pending}>
            {t.endConfirm}
          </Button>
        </div>
      </details>
    </form>
  );
}
