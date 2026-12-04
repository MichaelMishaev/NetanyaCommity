import type { ComponentProps } from 'react';

/** A labelled multi-line field with its error under it, styled as `TextField`. */
export function TextAreaField({
  label,
  name,
  error,
  ...textarea
}: ComponentProps<'textarea'> & { label: string; name: string; error?: string | undefined }) {
  const id = `field-${name}`;
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-subhead font-semibold">
        {label}
      </label>
      <textarea
        id={id}
        name={name}
        rows={4}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className="w-full min-w-0 rounded-tile bg-fill px-3.5 py-3 text-body"
        {...textarea}
      />
      {error && (
        <p id={`${id}-error`} role="alert" className="text-subhead font-semibold text-bad">
          {error}
        </p>
      )}
    </div>
  );
}
