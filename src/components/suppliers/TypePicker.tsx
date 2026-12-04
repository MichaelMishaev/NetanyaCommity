import type { ReactNode } from 'react';
import { Icon } from '@/components/common/Icon';
import { cn } from '@/lib/utils';
import { suppliers as t } from '@/locales/he/suppliers';
import { SUPPLIER_LIMITS, type SupplierCategory } from '@/server/contracts';

type TypePickerProps = {
  categories: SupplierCategory[];
  selected: string[];
  newName: string;
  error: ReactNode;
  newNameError: ReactNode;
  /** After a conflict: the types differ from the stored ones. */
  conflictNote: ReactNode;
};

/**
 * The vendor's types as ticks, and a field for one that is not listed. Everything works without JavaScript.
 * Keyed by its values, so a form reset after a save attempt shows what was submitted.
 */
export function TypePicker({ categories, selected, newName, error, newNameError, conflictNote }: TypePickerProps) {
  const describedBy = ['types-hint', conflictNote ? 'types-conflict' : null, error ? 'types-error' : null]
    .filter(Boolean)
    .join(' ');
  return (
    <fieldset key={`${selected.join()}|${newName}`} aria-describedby={describedBy} className="grid min-w-0 gap-1.5">
      <legend className="mb-1.5 text-subhead font-semibold">{t.types.legend}</legend>
      <p id="types-hint" className="text-footnote text-label-3">
        {t.types.hint}
      </p>
      <div className="flex flex-wrap gap-2">
        {categories.map((category) => (
          <label
            key={category.id}
            className="group inline-flex min-h-11 items-center gap-1.5 rounded-full border border-gray bg-fill-2 px-3.5 text-subhead has-checked:border-tint has-checked:bg-tint-soft has-checked:font-semibold has-focus-visible:outline-2"
          >
            <input
              type="checkbox"
              name="categoryIds"
              value={category.id}
              defaultChecked={selected.includes(category.id)}
              className="sr-only"
            />
            <Icon name="check" className="hidden size-4 group-has-checked:block" />
            {category.name}
          </label>
        ))}
      </div>
      <details open={newName !== '' || Boolean(newNameError)}>
        <summary className="flex min-h-11 cursor-pointer items-center gap-1.5 text-subhead font-semibold text-tint-ink">
          <Icon name="plus" className="size-4" />
          {t.types.other}
        </summary>
        <div className="grid gap-1.5">
          <label htmlFor="field-newCategory" className="text-subhead font-semibold">
            {t.types.newName}
          </label>
          <input
            id="field-newCategory"
            name="newCategory"
            type="text"
            autoComplete="off"
            maxLength={SUPPLIER_LIMITS.category}
            defaultValue={newName}
            aria-invalid={newNameError ? true : undefined}
            aria-describedby={newNameError ? 'newCategory-error' : undefined}
            className={cn(
              'min-h-12 w-full rounded-tile border bg-fill-2 px-3.5 text-body text-label',
              newNameError ? 'border-bad' : 'border-gray',
            )}
          />
          {newNameError && (
            <p id="newCategory-error" className="text-subhead font-semibold text-bad">
              {newNameError}
            </p>
          )}
        </div>
      </details>
      {conflictNote && (
        <p id="types-conflict" className="flex items-start gap-1.5 text-subhead font-semibold text-warn">
          <Icon name="alert" className="mt-[0.15em] size-[1.1em]" />
          <span className="min-w-0">{conflictNote}</span>
        </p>
      )}
      {error && (
        <p id="types-error" className="text-subhead font-semibold text-bad">
          {error}
        </p>
      )}
    </fieldset>
  );
}
