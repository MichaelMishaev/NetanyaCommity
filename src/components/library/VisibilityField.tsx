import { libraryAdmin as t } from '@/locales/he/library';

/**
 * "לא גלוי" or "גלוי לכולם" (D-032). Keyed by the default: React applies it only on mount and resets the form
 * after an action, so a refused choice stays.
 */
export function VisibilityField({ defaultValue }: { defaultValue: 'true' | 'false' }) {
  return (
    <fieldset key={defaultValue} className="grid gap-1">
      <legend className="mb-1.5 text-subhead font-semibold">{t.visibility}</legend>
      {(
        [
          ['false', t.hidden],
          ['true', t.visible],
        ] as const
      ).map(([value, label]) => (
        <label key={value} className="flex min-h-11 items-center gap-3 rounded-tile bg-fill px-3.5 text-body">
          <input
            type="radio"
            name="visible"
            value={value}
            defaultChecked={value === defaultValue}
            className="size-5 shrink-0 accent-tint"
          />
          {label}
        </label>
      ))}
      <p className="pt-1 text-footnote text-label-3">{t.care}</p>
    </fieldset>
  );
}
