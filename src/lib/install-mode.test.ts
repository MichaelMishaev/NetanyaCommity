import { describe, expect, it } from 'vitest';
import { installMode, isAppleTouchDevice, type InstallEnv } from './install-mode';

const UA = {
  iphoneSafari:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1',
  iphoneChrome:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/139.0.7258.76 Mobile/15E148 Safari/604.1',
  ipadDesktopMode:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15',
  androidChrome:
    'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36',
  windowsFirefox: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:145.0) Gecko/20100101 Firefox/145.0',
};

function env(overrides: Partial<InstallEnv>): InstallEnv {
  return { standalone: false, canPrompt: false, userAgent: UA.androidChrome, maxTouchPoints: 5, ...overrides };
}

describe('isAppleTouchDevice', () => {
  it('knows an iPhone in Safari and in another iOS browser', () => {
    expect(isAppleTouchDevice(UA.iphoneSafari, 5)).toBe(true);
    expect(isAppleTouchDevice(UA.iphoneChrome, 5)).toBe(true);
  });

  it('knows an iPad that asks for the desktop site by its touch screen, and a Mac by its lack of one', () => {
    expect(isAppleTouchDevice(UA.ipadDesktopMode, 5)).toBe(true);
    expect(isAppleTouchDevice(UA.ipadDesktopMode, 0)).toBe(false);
  });

  it('is false on Android and Windows', () => {
    expect(isAppleTouchDevice(UA.androidChrome, 5)).toBe(false);
    expect(isAppleTouchDevice(UA.windowsFirefox, 0)).toBe(false);
  });
});

describe('installMode', () => {
  it('offers nothing inside the installed app, even when an install event is held', () => {
    expect(installMode(env({ standalone: true, canPrompt: true }))).toBe('none');
    expect(installMode(env({ standalone: true, userAgent: UA.iphoneSafari }))).toBe('none');
  });

  it("uses the browser's own install dialog when it handed one over", () => {
    expect(installMode(env({ canPrompt: true }))).toBe('prompt');
  });

  it('shows the steps on an iPhone or iPad, which has no install dialog', () => {
    expect(installMode(env({ userAgent: UA.iphoneSafari }))).toBe('ios-steps');
    expect(installMode(env({ userAgent: UA.ipadDesktopMode, maxTouchPoints: 5 }))).toBe('ios-steps');
  });

  it('offers nothing where the browser gave no install dialog and there are no steps to show', () => {
    expect(installMode(env({}))).toBe('none');
    expect(installMode(env({ userAgent: UA.windowsFirefox, maxTouchPoints: 0 }))).toBe('none');
  });
});
