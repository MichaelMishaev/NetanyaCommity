'use client';

import { Drawer } from '@base-ui/react/drawer';
import Image from 'next/image';
import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

/**
 * The top bar's small glass capsule (design.md §7, D-025): drawn 32px tall so it stays quieter than the logo, with
 * an unseen margin around it that keeps the touch target 44px. Once the page's title has scrolled away, the compact
 * title needs the room: the word moves to screen readers only and a round icon stays.
 */
export const capsule =
  'glass press relative flex h-8 shrink-0 items-center justify-center gap-1 rounded-full ps-2.5 pe-3 text-footnote font-semibold text-label before:absolute before:-inset-1.5 group-data-[scrolled=true]:w-8 group-data-[scrolled=true]:p-0 narrow:group-data-[scrolled=true]:w-auto narrow:group-data-[scrolled=true]:ps-2.5 narrow:group-data-[scrolled=true]:pe-3';

export function CapsuleContent({ icon, label }: { icon: IconName; label: string }) {
  return (
    <>
      <Icon name={icon} className="size-4 text-tint-ink" />
      <span className="group-data-[scrolled=true]:sr-only narrow:group-data-[scrolled=true]:not-sr-only">{label}</span>
    </>
  );
}

type TopSheetProps = {
  icon: IconName;
  /** The word on the capsule that opens the sheet. */
  label: string;
  title: string;
  lead: string;
  closeLabel: string;
  children: ReactNode;
};

/** A capsule of the top bar and the glass bottom sheet it opens: install (D-021) and share (D-048). */
export function TopSheet({ icon, label, title, lead, closeLabel, children }: TopSheetProps) {
  return (
    <Drawer.Root>
      <Drawer.Trigger className={capsule}>
        <CapsuleContent icon={icon} label={label} />
      </Drawer.Trigger>
      <Drawer.Portal>
        <Drawer.Backdrop className="fixed inset-0 z-50 bg-scrim opacity-[calc(1-var(--drawer-swipe-progress,0))] transition-opacity duration-[460ms] ease-sheet data-starting-style:opacity-0 data-ending-style:opacity-0 data-swiping:duration-0 motion-reduce:transition-none" />
        <Drawer.Viewport className="fixed inset-0 z-50 flex items-end justify-center">
          <Drawer.Popup className="glass relative max-h-[calc(100svh-24px)] w-full max-w-phone overflow-y-auto overscroll-contain rounded-t-sheet px-5 pt-2 pb-[calc(24px+env(safe-area-inset-bottom))] outline-none [--glass-a:var(--glass-sheet-a)] [transform:translateY(var(--drawer-swipe-movement-y,0px))] transition-transform duration-[460ms] ease-sheet data-starting-style:[transform:translateY(100%)] data-ending-style:[transform:translateY(100%)] data-swiping:select-none motion-reduce:transition-none">
            <div aria-hidden="true" className="mx-auto mb-2 h-[5px] w-9 rounded-full bg-label-3/35" />
            <Drawer.Content className="grid gap-4">
              <div className="flex items-start justify-between gap-3">
                <Drawer.Title className="pt-2 text-section font-bold">{title}</Drawer.Title>
                <Drawer.Close
                  aria-label={closeLabel}
                  className="press grid size-11 shrink-0 place-items-center rounded-full bg-fill text-label-2"
                >
                  <Icon name="x" className="size-5" />
                </Drawer.Close>
              </div>
              <div className="flex items-center gap-3">
                {/* The icon the home screen shows: the logo, as iOS rounds it. */}
                <Image
                  src="/icons/icon-192.png"
                  alt=""
                  width={56}
                  height={56}
                  className="size-14 shrink-0 rounded-[13px] bg-white shadow-[0_0_0_0.5px_rgb(0_0_0/0.12),0_4px_12px_rgb(0_0_0/0.1)]"
                />
                <Drawer.Description className="text-subhead leading-[1.55] text-label-2">{lead}</Drawer.Description>
              </div>
              {children}
            </Drawer.Content>
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
