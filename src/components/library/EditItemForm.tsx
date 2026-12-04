'use client';

import { useActionState } from 'react';
import { Button } from '@/components/common/Button';
import { libraryAdmin as t } from '@/locales/he/library';
import { updateItemAction, type ItemFormState } from '@/server/admin/library/actions';
import type { ItemInput } from '@/server/admin/library/validation';
import { ItemFields } from './ItemFields';
import { VisibilityField } from './VisibilityField';

const IDLE: ItemFormState = { status: 'idle' };

/** Edits a file's details and visibility. Typed values stay when the server refuses them. */
export function EditItemForm({
  itemId,
  saved,
  withheld = false,
}: {
  itemId: string;
  /** A withheld file cannot be shown, so it has no visibility to choose (D-047). */
  withheld?: boolean | undefined;
  saved: ItemInput & { visible: boolean };
}) {
  const [state, action, pending] = useActionState(updateItemAction, IDLE);
  const invalid = state.status === 'invalid' ? state : null;
  const visible = invalid ? invalid.values.visible === 'true' : saved.visible;

  return (
    <form action={action} noValidate className="grid gap-4">
      <input type="hidden" name="itemId" value={itemId} />
      <ItemFields values={invalid?.values ?? saved} errors={invalid?.errors ?? {}} />
      {!withheld && <VisibilityField defaultValue={visible ? 'true' : 'false'} />}
      <Button type="submit" variant="primary" disabled={pending}>
        {t.save}
      </Button>
    </form>
  );
}
