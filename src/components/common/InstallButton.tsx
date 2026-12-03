'use client';

import { Drawer } from '@base-ui/react/drawer';
import Image from 'next/image';
import { useSyncExternalStore } from 'react';
import type { InstallMode } from '@/lib/install-mode';
import { common } from '@/locales/he/common';
import { Icon, type IconName } from './Icon';
import { createInstallStore } from './install-store';

// At module scope, so the browser's install event is held even when it fires before React mounts.
const store = typeof window === 'undefined' ? null : createInstallStore(window);
const subscribe = (onChange: () => void) => store?.subscribe(onChange) ?? (() => {});
const getMode = (): InstallMode => store?.getMode() ?? 'none';
// The server cannot know the device, so the control appears only after hydration.
const getServerMode = (): InstallMode => 'none';

/**
 * A small glass capsule (design.md §7, D-025): drawn 32px tall so it stays quieter than the logo, with an
 * unseen margin around it that keeps the touch target 44px. Once the page's title has scrolled away, the
 * compact title needs the room: the word moves to screen readers only and a round icon stays.
 */
const capsule =
  'glass press relative flex h-8 shrink-0 items-center justify-center gap-1 rounded-full ps-2.5 pe-3 text-footnote font-semibold text-label before:absolute before:-inset-1.5 group-data-[scrolled=true]:w-8 group-data-[scrolled=true]:p-0 narrow:group-data-[scrolled=true]:w-auto narrow:group-data-[scrolled=true]:ps-2.5 narrow:group-data-[scrolled=true]:pe-3';

function CapsuleContent() {
  return (
    <>
      <Icon name="install" className="size-4 text-tint-ink" />
      <span className="group-data-[scrolled=true]:sr-only narrow:group-data-[scrolled=true]:not-sr-only">
        {common.install.button}
      </span>
    </>
  );
}

/** What each iPhone step points at, in the order of `common.install.steps`. */
const STEP_ICONS: readonly (IconName | null)[] = ['share', 'addSquare', null];

/** iPhone and iPad have no install dialog: the capsule opens a sheet with the steps (D-021). */
function IosInstallSheet() {
  const t = common.install;
  return (
    <Drawer.Root>
      <Drawer.Trigger className={capsule}>
        <CapsuleContent />
      </Drawer.Trigger>
      <Drawer.Portal>
        <Drawer.Backdrop className="fixed inset-0 z-50 bg-scrim opacity-[calc(1-var(--drawer-swipe-progress,0))] transition-opacity duration-[460ms] ease-sheet data-starting-style:opacity-0 data-ending-style:opacity-0 data-swiping:duration-0 motion-reduce:transition-none" />
        <Drawer.Viewport className="fixed inset-0 z-50 flex items-end justify-center">
          <Drawer.Popup className="glass relative max-h-[calc(100svh-24px)] w-full max-w-phone overflow-y-auto overscroll-contain rounded-t-sheet px-5 pt-2 pb-[calc(24px+env(safe-area-inset-bottom))] outline-none [--glass-a:var(--glass-sheet-a)] [transform:translateY(var(--drawer-swipe-movement-y,0px))] transition-transform duration-[460ms] ease-sheet data-starting-style:[transform:translateY(100%)] data-ending-style:[transform:translateY(100%)] data-swiping:select-none motion-reduce:transition-none">
            <div aria-hidden="true" className="mx-auto mb-2 h-[5px] w-9 rounded-full bg-label-3/35" />
            <Drawer.Content className="grid gap-4">
              <div className="flex items-start justify-between gap-3">
                <Drawer.Title className="pt-2 text-section font-bold">{t.sheetTitle}</Drawer.Title>
                <Drawer.Close
                  aria-label={t.close}
                  className="press grid size-11 shrink-0 place-items-center rounded-full bg-fill text-label-2"
                >
                  <Icon name="x" className="size-5" />
                </Drawer.Close>
              </div>
              <div className="flex items-center gap-3">
                {/* The icon the home screen will show: the logo, as iOS rounds it. */}
                <Image
                  src="/icons/icon-192.png"
                  alt=""
                  width={56}
                  height={56}
                  className="size-14 shrink-0 rounded-[13px] bg-white shadow-[0_0_0_0.5px_rgb(0_0_0/0.12),0_4px_12px_rgb(0_0_0/0.1)]"
                />
                <Drawer.Description className="text-subhead leading-[1.55] text-label-2">
                  {t.sheetLead}
                </Drawer.Description>
              </div>
              <ol className="overflow-hidden rounded-card bg-card">
                {t.steps.map((step, index) => {
                  const icon = STEP_ICONS[index];
                  return (
                    <li key={step} className="group/step flex items-center gap-3 ps-4">
                      <span
                        aria-hidden="true"
                        className="grid size-8 shrink-0 place-items-center rounded-full bg-tint-soft text-subhead font-bold text-tint-ink"
                      >
                        {index + 1}
                      </span>
                      <span className="flex min-h-15 flex-1 items-center gap-3 border-b py-3 pe-4 group-last/step:border-b-0">
                        <span className="flex-1 text-body leading-[1.45]">{step}</span>
                        {icon && <Icon name={icon} className="size-6 text-tint-ink" />}
                      </span>
                    </li>
                  );
                })}
              </ol>
              <p className="text-footnote text-label-3">{t.inAppNote}</p>
            </Drawer.Content>
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

/**
 * The top bar's install control on the home (D-021). Where the browser hands over its install dialog
 * (Chrome, Edge, Samsung Internet) it opens that; on iPhone and iPad it shows the steps; inside the
 * installed app, and in browsers that offer neither, it is absent.
 */
export function InstallButton() {
  const mode = useSyncExternalStore(subscribe, getMode, getServerMode);
  if (mode === 'ios-steps') return <IosInstallSheet />;
  if (mode !== 'prompt') return null;
  return (
    <button
      type="button"
      className={capsule}
      onClick={() => {
        // A dialog that fails to open leaves nothing to tell the visitor; the store has dropped it.
        store?.promptInstall().catch(() => {});
      }}
    >
      <CapsuleContent />
    </button>
  );
}
