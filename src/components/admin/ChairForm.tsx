'use client';

import { useActionState } from 'react';
import { Button } from '@/components/common/Button';
import { admin } from '@/locales/he/admin';
import type { AdminMember } from '@/server/contracts';
import { addChairAction, updateChairAction, type ChairFormState } from '@/server/admin/schools/actions';
import { schoolError } from './school-errors';
import { TextField } from './TextField';

const t = admin.schools;
const IDLE: ChairFormState = { status: 'idle' };

/**
 * Adds the chairperson, or corrects the current one. One component holds both actions, so that a second
 * chairperson sent from a stale page is still answered when the page, without JavaScript, now shows the first.
 */
export function ChairForm({ schoolId, chair }: { schoolId: string; chair: AdminMember | null }) {
  const [added, addAction, adding] = useActionState(addChairAction, IDLE);
  const [updated, updateAction, updating] = useActionState(updateChairAction, IDLE);
  const state = chair ? updated : added;
  const invalid = state.status === 'invalid' ? state : null;
  const occupied = added.status === 'occupied' ? added : null;
  const saved = chair ?? { fullName: '', positionTitle: t.defaultPosition };
  const values = invalid?.values ?? (chair ? saved : (occupied?.values ?? saved));

  return (
    <div className="grid gap-4">
      {occupied && (
        <p role="alert" className="rounded-tile bg-bad-bg px-4 py-3 text-subhead font-semibold text-bad">
          {t.occupied}
        </p>
      )}
      {/* Keyed by what is saved: after a change the fields show it as the server stored it. */}
      <form
        key={JSON.stringify([chair?.id, saved.fullName, saved.positionTitle])}
        action={chair ? updateAction : addAction}
        noValidate
        className="grid gap-4"
      >
        <input type="hidden" name="schoolId" value={schoolId} />
        {chair && <input type="hidden" name="chairId" value={chair.id} />}
        {chair && <p className="text-subhead text-label-2">{t.correctionHint}</p>}
        <TextField
          label={admin.leadership.fullName}
          name="fullName"
          id="chair-fullName"
          defaultValue={values.fullName}
          autoComplete="off"
          error={schoolError(invalid?.errors.fullName)}
        />
        <TextField
          label={admin.leadership.positionTitle}
          name="positionTitle"
          id="chair-positionTitle"
          defaultValue={values.positionTitle}
          autoComplete="off"
          error={schoolError(invalid?.errors.positionTitle)}
        />
        <Button type="submit" variant="primary" disabled={adding || updating}>
          {chair ? admin.leadership.save : t.addChair}
        </Button>
      </form>
    </div>
  );
}
