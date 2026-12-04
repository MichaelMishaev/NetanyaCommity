import type { ComponentProps } from 'react';

/**
 * A labelled select with its error under it, styled as `TextField`. React applies a select's `defaultValue`
 * only when it mounts and resets the form after an action, so it is keyed by that value: a refused choice stays.
 */
export function SelectField({
  label,
  name,
  error,
  defaultValue,
  children,
  ...select
}: Omit<ComponentProps<'select'>, 'defaultValue'> & {
  label: string;
  name: string;
  defaultValue: string;
  error?: string | undefined;
}) {
  const id = `field-${name}`;
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-subhead font-semibold">
        {label}
      </label>
      <select
        key={defaultValue}
        id={id}
        name={name}
        defaultValue={defaultValue}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className="min-h-12 w-full min-w-0 rounded-tile bg-fill px-3.5 text-body"
        {...select}
      >
        {children}
      </select>
      {error && (
        <p id={`${id}-error`} role="alert" className="text-subhead font-semibold text-bad">
          {error}
        </p>
      )}
    </div>
  );
}
