'use client';

import { useSyncExternalStore } from 'react';
import type { InstallMode } from '@/lib/install-mode';
import { common } from '@/locales/he/common';
import { Icon, type IconName } from './Icon';
import { createInstallStore } from './install-store';
import { capsule, CapsuleContent, TopSheet } from './TopSheet';

// At module scope, so the browser's install event is held even when it fires before React mounts.
const store = typeof window === 'undefined' ? null : createInstallStore(window);
const subscribe = (onChange: () => void) => store?.subscribe(onChange) ?? (() => {});
const getMode = (): InstallMode => store?.getMode() ?? 'none';
// The server cannot know the device, so the control appears only after hydration.
const getServerMode = (): InstallMode => 'none';

/** What each iPhone step points at, in the order of `common.install.steps`. */
const STEP_ICONS: readonly (IconName | null)[] = ['share', 'addSquare', null];

/** iPhone and iPad have no install dialog: the capsule opens a sheet with the steps (D-021). */
function IosInstallSheet() {
  const t = common.install;
  return (
    <TopSheet icon="install" label={t.button} title={t.sheetTitle} lead={t.sheetLead} closeLabel={t.close}>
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
    </TopSheet>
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
      <CapsuleContent icon="install" label={common.install.button} />
    </button>
  );
}
