'use client';

import { useEffect, useRef, type SyntheticEvent } from 'react';
import { TextAreaField } from '@/components/admin/TextAreaField';
import { TextField } from '@/components/admin/TextField';
import { Button } from '@/components/common/Button';
import { protocols } from '@/locales/he/protocols';
import { PROTOCOL_LIMITS, type FileInfo } from '@/server/contracts';
import { comparable, readDraft, removeDraft, writeDraft } from './draft';
import { fileSize } from './format';

const t = protocols.admin;

type ProtocolFormProps = {
  /** Null for a new protocol. */
  protocolId: string | null;
  title: string;
  /** `YYYY-MM-DD`; empty for a new protocol. */
  date: string;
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
 * Writes or edits a protocol: a plain multipart post to the upload route, so it works without
 * JavaScript. With it, what was sent is kept: put back after a refusal (after a conflict only the text, never the
 * visibility), forgotten on proof of a successful save, and otherwise offered, never applied by itself.
 * The caller keys it by the stored version, so it never shows an older one's values.
 */
export function ProtocolForm({ protocolId, title, date, body, visible, version, file, refused, saved }: ProtocolFormProps) {
  const draftKey = protocolId ?? 'new';
  const form = useRef<HTMLFormElement>(null);
  const restored = useRef<HTMLParagraphElement>(null);
  const offer = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // A protocol just created lands here from the form of a new one: that draft is spent.
    if (saved !== null) removeDraft('new');
    const draft = readDraft(draftKey);
    if (offer.current) offer.current.hidden = true;
    if (!draft || !form.current) return;
    if (refused) {
      const area = form.current.querySelector('textarea');
      if (area) area.value = draft.body;
      for (const [name, value] of [['title', draft.title], ['date', draft.date]] as const) {
        const input = form.current.querySelector<HTMLInputElement>(`input[name="${name}"]`);
        if (input && value !== '') input.value = value;
      }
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
      removeDraft(draftKey);
      return;
    }
    if (offer.current) offer.current.hidden = !differs || comparable(draft.body) === '';
  }, [draftKey, body, refused, saved]);

  function keep(event: SyntheticEvent<HTMLFormElement>) {
    const data = new FormData(event.currentTarget);
    const text = data.get('body');
    const titleValue = data.get('title');
    const dateValue = data.get('date');
    writeDraft(draftKey, {
      title: typeof titleValue === 'string' ? titleValue : '',
      date: typeof dateValue === 'string' ? dateValue : '',
      body: typeof text === 'string' ? text : '',
      visible: data.get('visible') === 'true' ? 'true' : 'false',
      version: version ?? 0,
    });
  }

  /** Puts the offered text, and nothing else, back in the form. */
  function takeOffer() {
    const draft = readDraft(draftKey);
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
      <input type="hidden" name="id" value={protocolId ?? ''} />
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
      <TextField label={t.titleField} name="title" defaultValue={title} maxLength={PROTOCOL_LIMITS.title} required />
      <TextField label={t.dateField} name="date" type="date" defaultValue={date} required />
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
