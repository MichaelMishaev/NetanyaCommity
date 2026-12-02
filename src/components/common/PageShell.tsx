import type { ReactNode } from 'react';
import { common } from '@/locales/he/common';
import { TabBar } from './TabBar';
import { TopBar, type BackLink } from './TopBar';

type PageShellProps = {
  children: ReactNode;
  /** A second line under the compact title once the h1 has scrolled away, e.g. the school year. */
  compactSubtitle?: ReactNode;
  /**
   * On a sub-page, its parent: a round glass back button at the start of the top bar, named by
   * `label`, e.g. `{ href: '/suppliers', label: 'ספקים' }`.
   */
  back?: BackLink | undefined;
};

/**
 * Wraps every page: skip link, top bar, `<main id="main">` and the tab bar, in the page column
 * (440px on phones, 720px from 768px, 1040px from 1024px). Each page renders one h1 in `children`.
 * The column is at least the screen's height and `<main>` takes the rest, so on a short page the tab
 * bar still rests at the bottom.
 */
export function PageShell({ children, compactSubtitle, back }: PageShellProps) {
  return (
    <>
      <a
        href="#main"
        className="absolute start-2 -top-30 z-40 flex min-h-11 items-center rounded-full bg-label px-4 font-semibold text-white focus:top-2"
      >
        {common.shell.skipLink}
      </a>
      <div
        id="top"
        className="relative mx-auto flex min-h-svh max-w-phone flex-col pb-[calc(12px+env(safe-area-inset-bottom))] md:max-w-tablet lg:max-w-desktop"
      >
        <TopBar compactSubtitle={compactSubtitle} back={back} />
        <main id="main" tabIndex={-1} className="flex flex-1 flex-col gap-5.5 px-4 lg:px-6">
          {children}
        </main>
        <TabBar />
      </div>
    </>
  );
}
