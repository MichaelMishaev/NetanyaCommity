import type { ComponentProps } from 'react';

/**
 * A labelled field with its error under it. 17px text: below 16px, iOS Safari zooms the page on focus.
 * The id comes from `name`; pass `id` when a page has two fields of one name.
 */
export function TextField({
  label,
  name,
  error,
  id: givenId,
  ...input
}: ComponentProps<'input'> & { label: string; name: string; error?: string | undefined }) {
  const id = givenId ?? `field-${name}`;
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-subhead font-semibold">
        {label}
      </label>
      <input
        id={id}
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className="min-h-12 w-full min-w-0 rounded-tile bg-fill px-3.5 text-body"
        {...input}
      />
      {error && (
        <p id={`${id}-error`} role="alert" className="text-subhead font-semibold text-bad">
          {error}
        </p>
      )}
    </div>
  );
}
