'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type CSSProperties } from 'react';
import { common } from '@/locales/he/common';
import { cn } from '@/lib/utils';
import { Icon, type IconName } from './Icon';

const TABS = [
  { href: '/', icon: 'home', label: common.tabs.home },
  { href: '/suppliers', icon: 'bag', label: common.tabs.suppliers },
  { href: '/bylaws', icon: 'book', label: common.tabs.bylaws },
] as const satisfies readonly { href: string; icon: IconName; label: string }[];

export function TabBar() {
  const pathname = usePathname();
  const onHome = pathname === '/';
  const [ready, setReady] = useState(false);
  const index = TABS.findIndex(({ href }) => pathname === href || (href !== '/' && pathname.startsWith(`${href}/`)));

  useEffect(() => {
    // Start the slide transition after the first paint.
    const frame = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  const pillStyle: CSSProperties & Record<'--tab-count' | '--tab-index', number> = {
    '--tab-count': TABS.length,
    '--tab-index': Math.max(index, 0),
  };

  return (
    <nav
      aria-label={common.tabs.label}
      className="glass glass-dock sticky bottom-[max(12px,env(safe-area-inset-bottom))] z-15 mx-auto mt-4.5 flex w-[calc(100%-32px)] max-w-phone rounded-tabbar p-1 narrow:static narrow:flex-wrap"
    >
      <span
        aria-hidden="true"
        style={pillStyle}
        className={cn(
          'tab-pill narrow:hidden',
          ready && 'motion-safe:[transition:transform_.5s_var(--ease-spring),opacity_.2s]',
          index < 0 && 'opacity-0',
        )}
      />
      {TABS.map((tab, tabIndex) => (
        <Link
          key={tab.href}
          href={onHome && tab.href === '/' ? '#top' : tab.href}
          aria-current={tabIndex === index ? (onHome ? 'location' : 'page') : undefined}
          className="press relative z-1 flex min-h-13.5 min-w-0 flex-1 basis-0 flex-col items-center justify-center gap-0.5 rounded-full px-0.5 py-1 text-center text-caption leading-[1.2] font-semibold aria-[current]:text-tint-ink narrow:basis-[3.25rem] narrow:aria-[current]:bg-tab-pill"
        >
          <Icon name={tab.icon} className="size-6" />
          <span>{tab.label}</span>
        </Link>
      ))}
    </nav>
  );
}
