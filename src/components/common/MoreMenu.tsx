'use client';

import { Menu } from '@base-ui/react/menu';
import { common } from '@/locales/he/common';
import { Icon } from './Icon';

/**
 * The top bar's "⋯" on the home and its glass menu (design.md §7). The menu holds only what has a
 * destination: today that is the way to the admin sign-in (D-010). The button is drawn as quietly as the
 * install capsule beside it (D-025): 32px round, with an unseen margin that keeps the touch target 44px.
 */
export function MoreMenu() {
  const t = common.shell;
  return (
    <Menu.Root>
      <Menu.Trigger
        aria-label={t.moreMenu}
        className="glass press relative grid size-8 shrink-0 place-items-center rounded-full text-label before:absolute before:-inset-1.5"
      >
        <Icon name="dots" className="size-5" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner align="end" sideOffset={10} collisionPadding={8} className="z-50 outline-none">
          <Menu.Popup className="glass relative w-68 max-w-[calc(100vw-16px)] origin-(--transform-origin) rounded-menu p-2 text-label outline-none [--glass-a:var(--glass-menu-a)] [transition:scale_.38s_var(--ease-sheet),opacity_.18s] data-starting-style:scale-45 data-starting-style:opacity-0 data-ending-style:scale-45 data-ending-style:opacity-0 motion-reduce:transition-none">
            {/* A native link keeps the public analytics runtime out of the admin document. */}
            <Menu.LinkItem
              closeOnClick
              href="/admin"
              className="flex min-h-12 items-center gap-3 rounded-[18px] px-3 py-1.5 outline-none data-highlighted:bg-fill"
            >
              <Icon name="lock" className="size-5.5 text-tint-ink" />
              <span className="min-w-0 flex-1">
                <span className="block text-body font-medium">{t.adminEntry}</span>
                <span className="block text-footnote text-label-2">{t.adminEntryHint}</span>
              </span>
            </Menu.LinkItem>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
