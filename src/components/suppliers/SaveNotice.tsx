'use client';

import { useEffect, useRef } from 'react';
import { Icon } from '@/components/common/Icon';

/**
 * The result of the last save on the vendor's page ("הספק נוסף", "השינוי נשמר", "לא שונה דבר"), with the ok
 * icon. Focus moves to it on arrival, so a screen reader reads it: a status present on first render is often
 * not announced (UX-P3). Without JavaScript it is still shown.
 */
export function SaveNotice({ text }: { text: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);
  return (
    <p
      ref={ref}
      role="status"
      tabIndex={-1}
      className="flex items-center gap-2 rounded-tile bg-ok-bg px-4 py-1.5 text-footnote font-semibold text-ok"
    >
      <Icon name="check" />
      {text}
    </p>
  );
}
