'use client';

import { useEffect, useRef, type SyntheticEvent } from 'react';
import { TextAreaField } from '@/components/admin/TextAreaField';
import { Button } from '@/components/common/Button';
import { protocols } from '@/locales/he/protocols';
import type { FileInfo } from '@/server/contracts';
import { comparable, readDraft, removeDraft, writeDraft } from './draft';
import { fileSize } from './format';

const t = protocols.admin;

type ProtocolFormProps = {
  eventId: string;
  body: string;
  visible: boolean;
  /** Null for a new protocol. */
  version: number | null;
  file: FileInfo | null;
  /** The page came back from a refused save: `conflict` when something else changed meanwhile. */
  refused: 'conflict' | 'other' | null;
  /** The version a successful save redirected here with. */
  saved: number | null;
};

/**
 * Writes or edits a meeting's protocol: a plain multipart post to the upload route, so it works without
 * JavaScript. With it, what was sent is kept: put back after a refusal (after a conflict only the text, never the
 * visibility), forgotten on proof of a successful save, and otherwise offered, never applied by itself.
 * The caller keys it by the stored version, so it never shows an older one's values.
 */
export function ProtocolForm({ eventId, body, visible, version, file, refused, saved }: ProtocolFormProps) {
  const form = useRef<HTMLFormElement>(null);
  const restored = useRef<HTMLParagraphElement>(null);
  const offer = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const draft = readDraft(eventId);
    if (offer.current) offer.current.hidden = true;
    if (!draft || !form.current) return;
    if (refused) {
      const area = form.current.querySelector('textarea');
      if (area) area.value = draft.body;
      if (refused === 'other') {
        const choice = form.current.querySelector<HTMLInputElement>('input[name="visible"]');
        if (choice) choice.checked = draft.visible === 'true';
      }
      if (restored.current) restored.current.hidden = false;
      return;
    }
    const differs = comparable(draft.body) !== comparable(body);
    // A `saved` no newer than what was sent from, with another text, is an old address: no proof of anything.
    if (saved !== null && (saved > draft.version || !differs)) {
      removeDraft(eventId);
      return;
    }
    if (offer.current) offer.current.hidden = !differs || comparable(draft.body) === '';
  }, [eventId, body, refused, saved]);

  function keep(event: SyntheticEvent<HTMLFormElement>) {
    const data = new FormData(event.currentTarget);
    const text = data.get('body');
    writeDraft(eventId, {
      body: typeof text === 'string' ? text : '',
      visible: data.get('visible') === 'true' ? 'true' : 'false',
      version: version ?? 0,
    });
  }

  /** Puts the offered text, and nothing else, back in the form. */
  function takeOffer() {
    const draft = readDraft(eventId);
    const area = form.current?.querySelector('textarea');
    if (draft && area) {
      area.value = draft.body;
      if (restored.current) restored.current.hidden = false;
    }
    if (offer.current) offer.current.hidden = true;
  }

  return (
    <form
      ref={form}
      action="/admin/protocols/upload"
      method="post"
      encType="multipart/form-data"
      onSubmit={keep}
      className="grid min-w-0 gap-4"
    >
      <input type="hidden" name="eventId" value={eventId} />
      <input type="hidden" name="version" value={version ?? ''} />
      <p ref={restored} hidden role="status" className="rounded-tile bg-info-bg px-3.5 py-2.5 text-subhead text-info">
        {refused === 'other' ? t.restored : t.restoredText}
      </p>
      <div ref={offer} hidden className="rounded-tile bg-info-bg px-3.5 py-2.5 text-info">
        <p className="pb-2 text-subhead">{t.offerNote}</p>
        <Button variant="gray" onClick={takeOffer}>
          {t.offerRestore}
        </Button>
      </div>
      <TextAreaField label={t.body} name="body" rows={14} defaultValue={body} />
      <div className="grid min-w-0 gap-1.5">
        <label htmlFor="field-file" className="text-subhead font-semibold">
          {t.file}
        </label>
        {file && (
          <p id="field-file-current" className="min-w-0 text-subhead wrap-anywhere text-label-2">
            {t.currentFile}
            <a href={`/files/${file.id}`} className="inline-flex min-h-11 items-center font-semibold text-tint-ink">
              <span dir="auto">{file.name}</span>
            </a>
            {` · ${fileSize(file.size)}. ${t.replaceHint}`}
          </p>
        )}
        <input
          id="field-file"
          name="file"
          type="file"
          accept=".pdf,.doc,.docx,.xlsx,.pptx,.odt,.ods,.odp,.csv,.txt,.jpg,.jpeg,.png"
          aria-describedby={file ? 'field-file-current' : undefined}
          className="min-h-11 w-full min-w-0 rounded-tile bg-fill px-3.5 py-2.5 text-subhead"
        />
      </div>
      {/* Keyed by the saved choice: React applies `defaultChecked` only on mount. */}
      <label key={String(visible)} className="flex min-h-11 items-center gap-3 text-body">
        <input
          type="checkbox"
          name="visible"
          value="true"
          defaultChecked={visible}
          className="size-6 shrink-0 accent-tint"
        />
        {t.showPublic}
      </label>
      <Button type="submit" variant="primary">
        {t.save}
      </Button>
    </form>
  );
}
