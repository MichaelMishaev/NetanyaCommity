import { describe, expect, it, vi } from 'vitest';
import { createInstallStore, type InstallWindow } from './install-store';

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const ANDROID =
  'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36';

function fakeWindow({ userAgent = ANDROID, standaloneMedia = false, iosStandalone = false } = {}) {
  const target = new EventTarget();
  const win: InstallWindow = {
    addEventListener: (type, listener) => target.addEventListener(type, listener),
    matchMedia: (query) => ({ matches: standaloneMedia && query === '(display-mode: standalone)' }),
    navigator: { userAgent, maxTouchPoints: 5, ...(iosStandalone ? { standalone: true } : {}) },
  };
  return { win, dispatch: (event: Event) => target.dispatchEvent(event) };
}

function installEvent(outcome: 'accepted' | 'dismissed') {
  const event = new Event('beforeinstallprompt', { cancelable: true });
  const prompt = vi.fn(async () => {});
  Object.assign(event, { prompt, userChoice: Promise.resolve({ outcome }) });
  return { event, prompt };
}

describe('createInstallStore', () => {
  it('holds the install event, stops the browser banner and tells subscribers', () => {
    const { win, dispatch } = fakeWindow();
    const store = createInstallStore(win);
    const onChange = vi.fn();
    store.subscribe(onChange);
    expect(store.getMode()).toBe('none');

    const { event } = installEvent('accepted');
    dispatch(event);

    expect(event.defaultPrevented).toBe(true);
    expect(store.getMode()).toBe('prompt');
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('opens the dialog once; after "install" the control is gone', async () => {
    const { win, dispatch } = fakeWindow();
    const store = createInstallStore(win);
    const { event, prompt } = installEvent('accepted');
    dispatch(event);

    await store.promptInstall();
    await store.promptInstall();

    expect(prompt).toHaveBeenCalledTimes(1);
    expect(store.getMode()).toBe('none');
  });

  it('after "not now" the used event is dropped, since it cannot open the dialog again', async () => {
    const { win, dispatch } = fakeWindow();
    const store = createInstallStore(win);
    dispatch(installEvent('dismissed').event);

    await store.promptInstall();

    expect(store.getMode()).toBe('none');
  });

  it('a failed dialog still drops the event and tells subscribers', async () => {
    const { win, dispatch } = fakeWindow();
    const store = createInstallStore(win);
    const event = new Event('beforeinstallprompt', { cancelable: true });
    Object.assign(event, {
      prompt: () => Promise.reject(new Error('InvalidStateError')),
      userChoice: new Promise(() => {}),
    });
    dispatch(event);
    const onChange = vi.fn();
    store.subscribe(onChange);

    await expect(store.promptInstall()).rejects.toThrow('InvalidStateError');
    expect(store.getMode()).toBe('none');
    expect(onChange).toHaveBeenCalled();
  });

  it('ignores an event that cannot open a dialog', () => {
    const { win, dispatch } = fakeWindow();
    const store = createInstallStore(win);
    dispatch(new Event('beforeinstallprompt', { cancelable: true }));
    expect(store.getMode()).toBe('none');
  });

  it('hides the control once the browser reports the app installed', () => {
    const { win, dispatch } = fakeWindow({ userAgent: IPHONE });
    const store = createInstallStore(win);
    expect(store.getMode()).toBe('ios-steps');

    dispatch(new Event('appinstalled'));

    expect(store.getMode()).toBe('none');
  });

  it('offers nothing inside the installed app, by display mode or by iOS standalone', () => {
    expect(createInstallStore(fakeWindow({ standaloneMedia: true }).win).getMode()).toBe('none');
    expect(createInstallStore(fakeWindow({ userAgent: IPHONE, iosStandalone: true }).win).getMode()).toBe('none');
  });

  it('stops telling a subscriber that unsubscribed', () => {
    const { win, dispatch } = fakeWindow();
    const store = createInstallStore(win);
    const onChange = vi.fn();
    const unsubscribe = store.subscribe(onChange);
    unsubscribe();
    dispatch(installEvent('accepted').event);
    expect(onChange).not.toHaveBeenCalled();
  });
});
