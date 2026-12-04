import { uploadError } from './library-errors';

/** Why the last upload was refused, from the address it redirected to. Nothing when it was not. */
export function UploadError({ code }: { code: string | string[] | undefined }) {
  const text = uploadError(code);
  if (!text) return null;
  return (
    <p role="alert" className="rounded-tile bg-bad-bg px-4 py-3 text-subhead font-semibold text-bad">
      {text}
    </p>
  );
}
