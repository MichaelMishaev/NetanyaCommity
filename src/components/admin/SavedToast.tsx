'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { Icon } from '@/components/common/Icon';
import { SAVED_COOKIE } from '@/lib/saved-flash';
import { admin } from '@/locales/he/admin';

const SHOWN_MS = 3500;
const never = () => () => {};
/**
 * Saves already announced, for as long as the page's JavaScript lives. On Back/Forward the router restores a
 * layout's old data, flash value and all, into a new instance. Written only by an effect, so never on the server.
 */
const announced = new Set<string>();

/**
 * "השינוי נשמר" above the tab bar after a save. The status region is always there and gets its text only
 * after hydration, so a screen reader announces it on a full page load too. Focus does not move.
 */
export function SavedToast({ flash }: { flash: string | undefined }) {
  const hydrated = useSyncExternalStore(never, () => true, () => false);
  // The last save heard of: a later render without the cookie does not cut its toast short.
  const fresh = flash !== undefined && !announced.has(flash) ? flash : undefined;
  const [latest, setLatest] = useState(fresh);
  if (fresh !== undefined && fresh !== latest) setLatest(fresh);
  const [expired, setExpired] = useState<string>();

  useEffect(() => {
    if (latest === undefined) return;
    announced.add(latest);
    document.cookie = `${SAVED_COOKIE}=; path=/admin; max-age=0`;
    const timer = setTimeout(() => setExpired(latest), SHOWN_MS);
    return () => clearTimeout(timer);
  }, [latest]);

  const shown = hydrated && latest !== undefined && latest !== expired;

  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(96px+env(safe-area-inset-bottom))] z-50 flex justify-center px-4"
    >
      {shown && (
        <p
          key={latest}
          className="flex items-center gap-2 rounded-full bg-ok-bg px-5 py-3 text-subhead font-semibold text-ok shadow-lg motion-safe:[animation:rise-in_.3s_ease-out_both]"
        >
          <Icon name="check" />
          {admin.saved}
        </p>
      )}
    </div>
  );
}
