'use client';

import { useEffect } from 'react';
import { eventAnchor } from './share-url';

/**
 * A shared link ends with `#event-<id>`. The browser scrolls to the row, but only this puts keyboard and screen
 * reader focus on it, and it does so again when the hash changes on the same page.
 */
export function FocusSharedEvent() {
  useEffect(() => {
    const focusRow = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      if (!id.startsWith(eventAnchor(''))) return;
      const row = document.getElementById(id);
      if (row === null) return;
      row.scrollIntoView({ block: 'center' });
      row.focus({ preventScroll: true });
    };
    focusRow();
    window.addEventListener('hashchange', focusRow);
    return () => window.removeEventListener('hashchange', focusRow);
  }, []);
  return null;
}
