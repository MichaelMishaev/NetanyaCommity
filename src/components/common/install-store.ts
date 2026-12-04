import { installMode, type InstallMode } from '@/lib/install-mode';

/** Chromium's install event (not in TypeScript's DOM types). It can open the dialog once. */
type BeforeInstallPromptEvent = Event & {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

function isInstallPromptEvent(event: Event): event is BeforeInstallPromptEvent {
  return typeof (event as Partial<BeforeInstallPromptEvent>).prompt === 'function';
}

/** The parts of `window` the store reads, so a test can pass its own. */
export type InstallWindow = {
  addEventListener(type: string, listener: (event: Event) => void): void;
  matchMedia?: (query: string) => { matches: boolean };
  navigator: { userAgent: string; maxTouchPoints: number; standalone?: boolean };
};

export type InstallStore = {
  subscribe(onChange: () => void): () => void;
  getMode(): InstallMode;
  /** Opens the browser's install dialog; resolves once the visitor has answered. */
  promptInstall(): Promise<void>;
};

/** The page runs as an installed app: `(display-mode: standalone)`, or iOS's `navigator.standalone`. */
export function isStandalone(target: Pick<InstallWindow, 'matchMedia'> & { navigator: object }): boolean {
  if (target.matchMedia?.('(display-mode: standalone)').matches === true) return true;
  // iOS's own flag, which TypeScript's `Navigator` does not know.
  return 'standalone' in target.navigator && target.navigator.standalone === true;
}

/**
 * Holds the browser's install offer for the top bar's install control (D-021). Create it at module
 * scope: Chromium may fire `beforeinstallprompt` before React has mounted, and a missed event does not
 * come back until the next page load.
 */
export function createInstallStore(target: InstallWindow): InstallStore {
  let deferred: BeforeInstallPromptEvent | null = null;
  let installed = false;
  const listeners = new Set<() => void>();
  const notify = () => {
    for (const listener of listeners) listener();
  };

  target.addEventListener('beforeinstallprompt', (event) => {
    if (!isInstallPromptEvent(event)) return;
    // The top bar's control opens the dialog instead of the browser's own banner.
    event.preventDefault();
    deferred = event;
    notify();
  });
  target.addEventListener('appinstalled', () => {
    deferred = null;
    installed = true;
    notify();
  });

  return {
    subscribe(onChange) {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
    getMode() {
      if (installed) return 'none';
      return installMode({
        standalone: isStandalone(target),
        canPrompt: deferred !== null,
        userAgent: target.navigator.userAgent,
        maxTouchPoints: target.navigator.maxTouchPoints,
      });
    },
    async promptInstall() {
      const event = deferred;
      if (!event) return;
      // An event opens the dialog once, whatever the answer; the browser offers a new one on a later visit.
      deferred = null;
      try {
        await event.prompt();
        const { outcome } = await event.userChoice;
        if (outcome === 'accepted') installed = true;
      } finally {
        notify();
      }
    },
  };
}
