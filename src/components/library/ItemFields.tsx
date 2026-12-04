import { TextAreaField } from '@/components/admin/TextAreaField';
import { TextField } from '@/components/admin/TextField';
import { libraryAdmin as t } from '@/locales/he/library';
import type { ItemInput, LibraryErrors } from '@/server/admin/library/validation';
import { LIBRARY_LIMITS } from '@/server/contracts';
import { libraryError } from './library-errors';

/** The title and description, shared by the new file's form and the edit form. */
export function ItemFields({
  values,
  errors = {},
}: {
  values: ItemInput;
  errors?: LibraryErrors;
}) {
  return (
    <>
      <TextField
        label={t.itemTitle}
        name="title"
        defaultValue={values.title}
        required
        maxLength={LIBRARY_LIMITS.title}
        autoComplete="off"
        error={libraryError(errors.title, LIBRARY_LIMITS.title)}
      />
      <TextAreaField
        label={t.description}
        name="description"
        defaultValue={values.description}
        maxLength={LIBRARY_LIMITS.description}
        error={libraryError(errors.description, LIBRARY_LIMITS.description)}
      />
    </>
  );
}
