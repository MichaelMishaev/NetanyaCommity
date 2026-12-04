import { libraryAdmin as t } from '@/locales/he/library';

/** What the server takes (docs/admin.md §4.8). The list only narrows the picker: the server checks the content. */
const ACCEPT = '.pdf,.doc,.docx,.xlsx,.pptx,.odt,.ods,.odp,.csv,.txt,.jpg,.jpeg,.png';

/** The labelled file picker of an upload form, with the allowed kinds and size under it. */
export function FileField() {
  return (
    // A file input has a wide intrinsic size: the column must be able to be narrower than it.
    <div className="grid grid-cols-[minmax(0,1fr)] gap-1.5">
      <label htmlFor="field-file" className="text-subhead font-semibold">
        {t.file}
      </label>
      <input
        id="field-file"
        name="file"
        type="file"
        required
        accept={ACCEPT}
        aria-describedby="field-file-hint"
        className="min-h-11 w-full max-w-full min-w-0 text-subhead file:me-3 file:min-h-11 file:rounded-full file:border-0 file:bg-fill file:px-4 file:font-semibold file:text-tint-ink"
      />
      <p id="field-file-hint" className="text-footnote text-label-3">
        {t.fileHint}
      </p>
    </div>
  );
}
