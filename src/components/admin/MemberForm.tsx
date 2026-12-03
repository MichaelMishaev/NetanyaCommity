'use client';

import { useActionState } from 'react';
import { Button } from '@/components/common/Button';
import { admin } from '@/locales/he/admin';
import type { MemberInput } from '@/server/contracts';
import { addMemberAction, updateMemberAction, type MemberFormState } from '@/server/admin/leadership/actions';
import { memberError } from './member-errors';
import { TextField } from './TextField';

const t = admin.leadership;
const IDLE: MemberFormState = { status: 'idle' };

/** Adds a member, or edits one when `editing` is given. Typed values stay when the server refuses them. */
export function MemberForm({ editing }: { editing?: (MemberInput & { id: string }) | undefined }) {
  const [state, action, pending] = useActionState(editing ? updateMemberAction : addMemberAction, IDLE);
  const values = state.status === 'invalid' ? state.values : (editing ?? { fullName: '', positionTitle: '' });
  const errors = state.status === 'invalid' ? state.errors : {};

  return (
    <form action={action} noValidate className="grid gap-4">
      {editing && <input type="hidden" name="membershipId" value={editing.id} />}
      <TextField
        label={t.fullName}
        name="fullName"
        defaultValue={values.fullName}
        autoComplete="off"
        error={memberError(errors.fullName)}
      />
      <TextField
        label={t.positionTitle}
        name="positionTitle"
        defaultValue={values.positionTitle}
        autoComplete="off"
        error={memberError(errors.positionTitle)}
      />
      <Button type="submit" variant="primary" disabled={pending}>
        {editing ? t.save : t.add}
      </Button>
    </form>
  );
}
