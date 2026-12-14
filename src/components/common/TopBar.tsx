'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { common } from '@/locales/he/common';
import { Icon } from './Icon';
import { InstallButton } from './InstallButton';
import { LogoMark } from './LogoMark';
import { MoreMenu } from './MoreMenu';
import { ShareButton } from './ShareButton';

/** A page's parent, e.g. `{ href: '/suppliers', label: 'ספקים' }` on a vendor's pages. */
export type BackLink = { href: string; label: string };

type TopBarProps = {
  compactSubtitle?: ReactNode;
  /** When set, a round glass back button at the inline start, named by `label`; the logo moves to the end. */
  back?: BackLink | undefined;
};

/** The round glass control of the top bar. The back button is 44px; the logo is 52px, so it can be seen. */
const roundGlass = 'glass press relative grid shrink-0 place-items-center rounded-full';

/**
 * Top bar (design.md §7): the logo's mark (the figures and waves, without the name, which is unreadable
 * this small) in a round glass button at the start, or, on a sub-page, a back
 * button there (its chevron points to the start, as iOS draws it in RTL) and the logo at the end. On the
 * home, the end holds the install control (D-021), where the browser or device can install the site, or
 * inside the installed app the share control (D-048), and the "⋯" menu. Once the page's h1 scrolls away, a fade appears behind the bar and the compact title (the h1's
 * text, plus `compactSubtitle`) shows in the middle. No notifications (D-026).
 */
export function TopBar({ compactSubtitle, back }: TopBarProps) {
  const pathname = usePathname();
  const onHome = pathname === '/';
  const onSuppliers = pathname === '/suppliers';
  const headerRef = useRef<HTMLElement>(null);
  const [scrolled, setScrolled] = useState(false);
  const [title, setTitle] = useState('');

  useEffect(() => {
    const header = headerRef.current;
    const heading = document.querySelector('main h1');
    if (!header || !heading) return;
    const barHeight = header.offsetHeight;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        setTitle(heading.textContent ?? '');
        const barBottom = entry.rootBounds?.top ?? barHeight;
        setScrolled(!entry.isIntersecting && entry.boundingClientRect.bottom <= barBottom);
      },
      { rootMargin: `-${barHeight}px 0px 0px 0px` },
    );
    observer.observe(heading);
    return () => observer.disconnect();
  }, [pathname]);

  useEffect(() => {
    // iOS Safari shows :active (the press feedback) only when a touch listener exists.
    const noop = () => {};
    document.addEventListener('touchstart', noop, { passive: true });
    return () => document.removeEventListener('touchstart', noop);
  }, []);

  return (
    <header
      ref={headerRef}
      data-scrolled={scrolled}
      className="top-veil group sticky top-0 z-20 flex items-center justify-between gap-3 px-4 pt-[calc(6px+env(safe-area-inset-top))] pb-1.5 narrow:static narrow:before:hidden lg:px-6"
    >
      {back && (
        <Link href={back.href} aria-label={back.label} className={cn(roundGlass, 'size-11')}>
          <Icon name="back" className="size-5.5" />
        </Link>
      )}
      <Link
        href={onHome ? '#top' : '/'}
        aria-label={onHome ? common.shell.logoToTop : common.shell.logoToHome}
        className={cn(roundGlass, 'size-13')}
      >
        <LogoMark />
      </Link>
      {onHome && !back && (
        // 12px apart: each control's 44px touch area reaches 6px past what is drawn.
        <div className="flex items-center gap-3">
          {/* Never both: install shows only in a browser, share only in the installed app. */}
          <InstallButton />
          <ShareButton />
          <MoreMenu />
        </div>
      )}
      {onSuppliers && <ShareButton href="/suppliers" />}
      <div
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute bottom-2.5 grid h-11 translate-y-2 content-center justify-items-center text-center leading-[1.2] opacity-0 [transition:opacity_.25s,translate_.4s_var(--ease-sheet)] group-data-[scrolled=true]:translate-y-0 group-data-[scrolled=true]:opacity-100 narrow:hidden',
          // The home's end holds two controls (install and "⋯"), so the title keeps further in.
          onHome && !back ? 'inset-x-27' : 'inset-x-17',
        )}
      >
        <b className="max-w-full truncate text-body font-semibold">{title}</b>
        {compactSubtitle !== undefined && <span className="text-caption text-label-2">{compactSubtitle}</span>}
      </div>
    </header>
  );
}
