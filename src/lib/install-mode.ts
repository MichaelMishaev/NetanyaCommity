/**
 * What the top bar's install control offers on this device (D-021):
 * - `prompt`: the browser handed over its own install dialog (Chromium's `beforeinstallprompt`).
 * - `ios-steps`: an iPhone or iPad, which has no install dialog; the control shows the steps instead.
 * - `none`: already running as an installed app, or a browser that offers neither.
 */
export type InstallMode = 'none' | 'prompt' | 'ios-steps';

export type InstallEnv = {
  /** The page runs as an installed app: `(display-mode: standalone)`, or iOS's `navigator.standalone`. */
  standalone: boolean;
  /** A `beforeinstallprompt` event is held and not yet used. */
  canPrompt: boolean;
  userAgent: string;
  maxTouchPoints: number;
};

/** iPhone, iPod or iPad, in any browser: on iOS they all add to the home screen through the share menu. */
export function isAppleTouchDevice(userAgent: string, maxTouchPoints: number): boolean {
  if (/iPhone|iPad|iPod/.test(userAgent)) return true;
  // iPadOS asks for desktop sites and says "Macintosh"; only its touch screen tells it from a Mac.
  return /Macintosh/.test(userAgent) && maxTouchPoints > 1;
}

export function installMode(env: InstallEnv): InstallMode {
  if (env.standalone) return 'none';
  if (env.canPrompt) return 'prompt';
  if (isAppleTouchDevice(env.userAgent, env.maxTouchPoints)) return 'ios-steps';
  return 'none';
}
