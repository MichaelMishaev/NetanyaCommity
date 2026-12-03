'use client';

import { useEffect } from 'react';

/**
 * Registers the service worker (`/sw.js`, D-021) in production builds only: in development it would
 * outlive the dev server's restarts and make changes hard to see.
 */
export function ServiceWorkerRegistration() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).catch(() => {
      // The site works the same without it; only the offline page is missing. Nothing to tell the visitor.
    });
  }, []);
  return null;
}
