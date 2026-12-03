import { createHash } from 'node:crypto';
import { OFFLINE_LOGO, offlinePageHtml } from './offline-page';

/** Every cache this worker makes starts with this; older versions' caches are deleted on activation. */
export const CACHE_PREFIX = 'netanya-offline-';

/**
 * The service worker (D-021), served at `/sw.js`. It changes nothing while the network works: pages
 * always come from the server, since the site shows live data (D-003). Only when a page cannot load
 * for lack of a connection does it answer with the offline page. It keeps one file, the logo for that
 * page, and touches no other request (data, scripts, form posts, images).
 *
 * The offline page is written into the script, so any change to the page or to this code changes the
 * script's bytes. The browser then installs the new worker by itself: there is no version to bump.
 */
export function serviceWorkerSource(): string {
  const body = `const OFFLINE_HTML = ${JSON.stringify(offlinePageHtml())};
const OFFLINE_LOGO = ${JSON.stringify(OFFLINE_LOGO)};

function offlineResponse() {
  return new Response(OFFLINE_HTML, {
    status: 503,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.add(OFFLINE_LOGO))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE)
          .map((name) => caches.delete(name)),
      );
      // Starts each page's request while the worker wakes up, so pages are not slower for having one.
      if (self.registration.navigationPreload) await self.registration.navigationPreload.enable();
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const preloaded = await event.preloadResponse;
          return preloaded || (await fetch(request));
        } catch {
          return offlineResponse();
        }
      })(),
    );
    return;
  }

  const url = new URL(request.url);
  if (url.origin === self.location.origin && url.pathname === OFFLINE_LOGO) {
    event.respondWith(caches.match(OFFLINE_LOGO).then((cached) => cached || fetch(request)));
  }
});
`;
  const version = createHash('sha256').update(body).digest('hex').slice(0, 12);
  return `'use strict';
const CACHE_PREFIX = ${JSON.stringify(CACHE_PREFIX)};
const CACHE = CACHE_PREFIX + ${JSON.stringify(version)};
${body}`;
}
