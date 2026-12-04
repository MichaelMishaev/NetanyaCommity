import { SelectField } from '@/components/admin/SelectField';
import { TextAreaField } from '@/components/admin/TextAreaField';
import { TextField } from '@/components/admin/TextField';
import { libraryAdmin as t } from '@/locales/he/library';
import type { ItemInput, LibraryErrors } from '@/server/admin/library/validation';
import { LIBRARY_LIMITS } from '@/server/contracts';
import { libraryError } from './library-errors';

export type CategoryOption = { id: string; name: string };

/** The title, category and description, shared by the new file's form and the edit form. */
export function ItemFields({
  categories,
  values,
  errors = {},
}: {
  categories: readonly CategoryOption[];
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
      <SelectField
        label={t.category}
        name="categoryId"
        defaultValue={values.categoryId}
        required
        error={libraryError(errors.categoryId)}
      >
        <option value="">{t.chooseCategory}</option>
        {categories.map((category) => (
          <option key={category.id} value={category.id}>
            {category.name}
          </option>
        ))}
      </SelectField>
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
