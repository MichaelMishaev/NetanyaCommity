'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';

const origin = 'https://hanhaga.netanya.club';
const measurementId = 'G-KRL1PWNK7Z';
const publicPages = new Set(['/', '/bylaws', '/events', '/library', '/protocols', '/suppliers']);

function reportingPath(pathname: string) {
  if (publicPages.has(pathname)) return pathname;
  if (/^\/protocols\/[^/]+$/.test(pathname)) return '/protocols/detail';
  if (/^\/suppliers\/types\/[^/]+$/.test(pathname)) return '/suppliers/type';
  if (pathname !== '/suppliers/new' && /^\/suppliers\/[^/]+$/.test(pathname)) return '/suppliers/detail';
  return null;
}

/** Public traffic only (PRD §4, F01/F04/F08); never send URL parameters, referrers or record IDs. */
export function GoogleAnalytics() {
  const pathname = usePathname();
  const previous = useRef<string | null>(null);

  useEffect(() => {
    if (window.location.origin !== origin || !pathname || previous.current === pathname) return;
    previous.current = pathname;
    const path = reportingPath(pathname);
    if (path === null) return;

    const browser = window as Window & { dataLayer?: IArguments[] };
    const queue = (browser.dataLayer ??= []);
    // Google expects the standard tag queue entries to be Arguments objects.
    const gtag: (...args: unknown[]) => void = function () {
      // eslint-disable-next-line prefer-rest-params
      queue.push(arguments);
    };

    const page = { page_location: origin + path, page_referrer: '', page_title: path };
    gtag('set', page);
    if (!document.getElementById('committee-ga4')) {
      gtag('js', new Date());
      gtag('config', measurementId, {
        send_page_view: false,
        allow_google_signals: false,
        allow_ad_personalization_signals: false,
      });

      const script = document.createElement('script');
      script.id = 'committee-ga4';
      script.async = true;
      script.src = 'https://www.googletagmanager.com/gtag/js?id=' + measurementId;
      document.head.append(script);
    }
    gtag('event', 'page_view', { ...page, send_to: measurementId });
  }, [pathname]);

  return null;
}
