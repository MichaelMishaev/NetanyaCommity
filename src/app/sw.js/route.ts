import { serviceWorkerSource } from '@/pwa/service-worker';

// Built once per server start; the script changes only with a deploy.
const source = serviceWorkerSource();

/**
 * The service worker (D-021). Served from the site's root so it covers every page. Never cached on the
 * way: the browser compares the script byte for byte to decide whether to install a new version.
 */
export function GET(): Response {
  return new Response(source, {
    headers: {
      'Content-Type': 'text/javascript; charset=utf-8',
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      'Content-Security-Policy': "default-src 'self'; script-src 'self'",
    },
  });
}
