'use client';

import { useState } from 'react';
import { Icon } from '@/components/common/Icon';
import { events as t } from '@/locales/he/events';
import { eventUrl } from './share-url';

type Result = 'idle' | 'copied' | 'failed';

/**
 * Sends one event on: the phone's share sheet where there is one, otherwise the link is copied. The link opens
 * the events page on this event (see `FocusSharedEvent`).
 */
export function EventShare({ eventId, title }: { eventId: string; title: string }) {
  const [result, setResult] = useState<Result>('idle');

  async function share() {
    const url = eventUrl(window.location.origin, eventId);
    if (typeof navigator.share === 'function') {
      // Closing the share sheet without choosing rejects too: nothing to report.
      await navigator.share({ title, url }).catch(() => {});
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setResult('copied');
    } catch {
      setResult('failed');
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => void share()}
        aria-label={`${t.share}: ${title}`}
        className="press -my-1 grid size-11 shrink-0 place-items-center rounded-full text-tint-ink"
      >
        <Icon name="share" className="size-5" />
      </button>
      <span role="status" className="sr-only">
        {result === 'copied' && t.shareCopied}
        {result === 'failed' && t.shareFailed}
      </span>
    </>
  );
}
