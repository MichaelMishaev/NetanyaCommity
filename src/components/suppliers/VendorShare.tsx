'use client';

import { useState } from 'react';
import { Button } from '@/components/common/Button';
import { Icon } from '@/components/common/Icon';
import { common } from '@/locales/he/common';
import { suppliers } from '@/locales/he/suppliers';

/** F04: share the public vendor detail link without transient save notices. */
export function VendorShare({ vendorId, title }: { vendorId: string; title: string }) {
  const [copied, setCopied] = useState(false);
  const [manualUrl, setManualUrl] = useState('');

  async function share() {
    const url = new URL(`/suppliers/${encodeURIComponent(vendorId)}`, window.location.origin).href;
    setCopied(false);
    setManualUrl('');

    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, url });
        return;
      } catch (error) {
        // Closing the share sheet should leave the clipboard alone.
        if (error instanceof DOMException && error.name === 'AbortError') return;
      }
    }

    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setManualUrl(url);
    }
  }

  return (
    <div>
      <Button className="w-full bg-card" onClick={() => void share()}>
        <Icon name="share" />
        {suppliers.detail.share}
      </Button>
      <p role="status" className="text-center text-footnote text-label-2 not-empty:mt-2">
        {copied && common.share.copied}
        {manualUrl && (
          <>
            {common.share.copyFailed}{' '}
            <span dir="ltr" className="select-all wrap-break-word">{manualUrl}</span>
          </>
        )}
      </p>
    </div>
  );
}
