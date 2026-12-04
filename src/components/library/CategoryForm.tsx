'use client';

import { useActionState } from 'react';
import { TextField } from '@/components/admin/TextField';
import { Button, buttonVariants } from '@/components/common/Button';
import { libraryAdmin as t } from '@/locales/he/library';
import { addCategoryAction, renameCategoryAction, type CategoryNameState } from '@/server/admin/library/actions';
import { LIBRARY_LIMITS } from '@/server/contracts';
import { libraryError } from './library-errors';

const IDLE: CategoryNameState = { status: 'idle' };

/** Adds a category. A typed name stays when the server refuses it. */
export function AddCategoryForm() {
  const [state, action, pending] = useActionState(addCategoryAction, IDLE);
  const invalid = state.status === 'invalid' ? state : null;

  return (
    <form action={action} noValidate className="grid gap-4">
      <TextField
        label={t.categoryName}
        name="name"
        id="category-name"
        defaultValue={invalid ? invalid.values.name : ''}
        autoComplete="off"
        error={libraryError(invalid?.errors.name, LIBRARY_LIMITS.category)}
      />
      <Button type="submit" variant="primary" disabled={pending}>
        {t.addCategory}
      </Button>
    </form>
  );
}

/** Renames a category, behind a second step that a refusal keeps open. */
export function RenameCategoryForm({ category }: { category: { id: string; name: string } }) {
  const [state, action, pending] = useActionState(renameCategoryAction, IDLE);
  const invalid = state.status === 'invalid' ? state : null;

  return (
    <details open={invalid ? true : undefined}>
      <summary className={`${buttonVariants({ variant: 'gray' })} w-full cursor-pointer list-none`}>
        {t.renameStep}
      </summary>
      <form action={action} noValidate className="grid gap-3 pt-3">
        <input type="hidden" name="categoryId" value={category.id} />
        <TextField
          label={t.newName}
          name="name"
          id={`rename-${category.id}`}
          defaultValue={invalid ? invalid.values.name : category.name}
          autoComplete="off"
          error={libraryError(invalid?.errors.name, LIBRARY_LIMITS.category)}
        />
        <Button type="submit" variant="primary" disabled={pending}>
          {t.saveName}
        </Button>
      </form>
    </details>
  );
}
