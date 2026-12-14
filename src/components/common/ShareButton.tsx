'use client';

import { useState, useSyncExternalStore } from 'react';
import { common } from '@/locales/he/common';
import { Button, buttonVariants } from './Button';
import { Icon } from './Icon';
import { isStandalone } from './install-store';
import { TopSheet } from './TopSheet';

// An installed app does not become a browser tab while it is open, so there is nothing to listen to.
const subscribe = () => () => {};
const getStandalone = () => isStandalone(window);
// The server cannot know, so the control appears only after hydration.
const getServerStandalone = () => false;

type Result = 'idle' | 'copied' | 'failed';

function ShareOptions({ href }: { href: string }) {
  const t = common.share;
  const [result, setResult] = useState<Result>('idle');
  const url = new URL(href, window.location.origin).href;
  const canShare = typeof navigator.share === 'function';

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setResult('copied');
    } catch {
      setResult('failed');
    }
  }

  return (
    <div className="grid gap-2.5">
      <a
        href={`https://wa.me/?text=${encodeURIComponent(url)}`}
        target="_blank"
        rel="noopener noreferrer"
        className={buttonVariants({ variant: 'primary' })}
      >
        <Icon name="chat" />
        {t.whatsapp}
      </a>
      <Button className="min-h-[50px]" onClick={copy}>
        <Icon name="clipboard" />
        {t.copy}
      </Button>
      {canShare && (
        <Button
          className="min-h-[50px]"
          // Closing the share menu without choosing rejects too, and the other two buttons stay: nothing to report.
          onClick={() => void navigator.share({ url }).catch(() => {})}
        >
          <Icon name="share" />
          {t.more}
        </Button>
      )}
      <p role="status" className="min-h-5 text-center text-footnote text-label-2">
        {result === 'copied' && t.copied}
        {result === 'failed' && (
          <>
            {t.copyFailed}{' '}
            <span dir="ltr" className="select-all wrap-break-word">
              {url}
            </span>
          </>
        )}
      </p>
    </div>
  );
}

/**
 * The top bar's share control (D-048), only inside the installed app: it has no address bar, so no way to send the
 * site on. It takes the install control's place.
 */
export function ShareButton({ href = '/' }: { href?: '/' | '/suppliers' }) {
  const standalone = useSyncExternalStore(subscribe, getStandalone, getServerStandalone);
  if (!standalone) return null;
  const t = common.share;
  const directory = href === '/suppliers';
  return (
    <TopSheet
      icon="share"
      label={t.button}
      title={directory ? t.directoryTitle : t.sheetTitle}
      lead={directory ? t.directoryLead : t.sheetLead}
      closeLabel={t.close}
    >
      <ShareOptions href={href} />
    </TopSheet>
  );
}
