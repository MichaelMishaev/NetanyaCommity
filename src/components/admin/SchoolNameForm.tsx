'use client';

import { useActionState } from 'react';
import { Button } from '@/components/common/Button';
import { admin } from '@/locales/he/admin';
import { SCHOOL_LIMITS } from '@/server/contracts';
import { addSchoolAction, renameSchoolAction, type SchoolNameState } from '@/server/admin/schools/actions';
import { schoolError } from './school-errors';
import { TextField } from './TextField';

const t = admin.schools;
const IDLE: SchoolNameState = { status: 'idle' };

/** Adds a school, or renames one when `school` is given. Typed values stay when the server refuses them. */
export function SchoolNameForm({ school }: { school?: { id: string; name: string } | undefined }) {
  const [state, action, pending] = useActionState(school ? renameSchoolAction : addSchoolAction, IDLE);
  const invalid = state.status === 'invalid' ? state : null;
  const saved = school?.name ?? '';

  return (
    // Keyed by the saved name: after a rename the field shows it as the server stored it.
    <form key={saved} action={action} noValidate className="grid gap-4">
      {school && <input type="hidden" name="schoolId" value={school.id} />}
      <TextField
        label={t.name}
        name="name"
        id="school-name"
        defaultValue={invalid ? invalid.values.name : saved}
        autoComplete="off"
        error={schoolError(invalid?.errors.name, SCHOOL_LIMITS.name)}
      />
      <Button type="submit" variant="primary" disabled={pending}>
        {school ? t.saveName : t.add}
      </Button>
    </form>
  );
}
