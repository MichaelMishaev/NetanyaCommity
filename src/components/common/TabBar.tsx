'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { common } from '@/locales/he/common';
import { cn } from '@/lib/utils';
import { Icon, type IconName } from './Icon';

type TabKey = 'home' | 'suppliers';
type Tab = {
  key: TabKey;
  icon: IconName;
  label: string;
  /** href on the home page, and elsewhere */
  onHome: string;
  elsewhere: string;
  /** the home section the tab follows while reading */
  section?: string;
};

// Only the destinations with data (D-018): בתי ספר and אירועים return, following their home sections
// with `section`, once those sections have data. חיפוש is left out until search exists (spec §6).
const TABS: readonly Tab[] = [
  { key: 'home', icon: 'home', label: common.tabs.home, onHome: '#top', elsewhere: '/' },
  { key: 'suppliers', icon: 'bag', label: common.tabs.suppliers, onHome: '/suppliers', elsewhere: '/suppliers' },
];

/**
 * The line, as a share of the viewport from the top, that a section's top must cross to become the one
 * being read. The mock used .45; at .3 a short section is not skipped for the next one.
 */
const READING_LINE = 0.3;

/**
 * Floating glass tab bar (design.md §7). On the home page a pill sits behind the section being read
 * (`aria-current="location"`); on the vendor pages ספקים is the current page.
 */
export function TabBar() {
  const pathname = usePathname();
  const onHome = pathname === '/';
  const [reading, setReading] = useState<TabKey>('home');
  const [ready, setReady] = useState(false);
  const pinned = useRef(false);

  const current: TabKey | null = onHome ? reading : pathname.startsWith('/suppliers') ? 'suppliers' : null;
  const index = current === null ? -1 : TABS.findIndex((tab) => tab.key === current);

  useEffect(() => {
    // The pill slides only after the first paint, so it does not fly in on load.
    const frame = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (!onHome) return;
    const targets = TABS.flatMap((tab) => {
      const element = tab.section ? document.getElementById(tab.section) : null;
      return element ? [{ key: tab.key, element }] : [];
    });
    const update = () => {
      if (pinned.current) return;
      const line = window.innerHeight * READING_LINE;
      let next: TabKey = 'home';
      for (const { key, element } of targets) if (element.getBoundingClientRect().top <= line) next = key;
      setReading(next);
    };
    // Fires when a section's top crosses the reading line, in either direction.
    const observer = new IntersectionObserver(update, { rootMargin: `0px 0px -${(1 - READING_LINE) * 100}% 0px` });
    for (const { element } of targets) observer.observe(element);
    // A tapped tab stays chosen while the page scrolls to it, until the reader scrolls themselves.
    const unpin = () => {
      if (!pinned.current) return;
      pinned.current = false;
      update();
    };
    const events = ['wheel', 'touchmove', 'keydown'] as const;
    for (const type of events) window.addEventListener(type, unpin, { passive: true });
    return () => {
      observer.disconnect();
      for (const type of events) window.removeEventListener(type, unpin);
    };
  }, [onHome]);

  const pillStyle: CSSProperties & Record<'--tab-count' | '--tab-index', number> = {
    '--tab-count': TABS.length,
    '--tab-index': Math.max(index, 0),
  };

  return (
    <nav
      aria-label={common.tabs.label}
      className="glass sticky bottom-[max(12px,env(safe-area-inset-bottom))] z-15 mx-auto mt-4.5 flex w-[calc(100%-32px)] max-w-phone rounded-tabbar p-1 narrow:static narrow:flex-wrap"
    >
      <span
        aria-hidden="true"
        style={pillStyle}
        className={cn(
          'tab-pill narrow:hidden',
          ready && '[transition:transform_.5s_var(--ease-spring),opacity_.2s]',
          index < 0 && 'opacity-0',
        )}
      />
      {TABS.map((tab) => {
        const isCurrent = tab.key === current;
        return (
          <Link
            key={tab.key}
            href={onHome ? tab.onHome : tab.elsewhere}
            aria-current={isCurrent ? (onHome ? 'location' : 'page') : undefined}
            onClick={() => {
              if (onHome && tab.key !== 'suppliers') {
                pinned.current = true;
                setReading(tab.key);
              }
            }}
            className="press relative z-1 flex min-h-13.5 min-w-0 flex-1 basis-0 flex-col items-center justify-center gap-0.5 rounded-full px-0.5 py-1 text-caption leading-[1.2] font-semibold aria-[current]:text-tint-ink narrow:basis-[3.25rem] narrow:aria-[current]:bg-tab-pill"
          >
            <Icon name={tab.icon} className="size-6" />
            <span>{tab.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
