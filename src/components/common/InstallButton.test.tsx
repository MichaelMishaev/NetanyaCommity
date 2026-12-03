import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { common } from '@/locales/he/common';

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const DESKTOP_CHROME =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36';

let userAgent = DESKTOP_CHROME;
let standalone = false;

beforeEach(() => {
  userAgent = DESKTOP_CHROME;
  standalone = false;
  vi.spyOn(window.navigator, 'userAgent', 'get').mockImplementation(() => userAgent);
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: standalone && query === '(display-mode: standalone)',
    media: query,
    addEventListener() {},
    removeEventListener() {},
  }));
  // Each test gets a fresh store: it is created when the module loads.
  vi.resetModules();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function renderButton() {
  const { InstallButton } = await import('./InstallButton');
  return render(
    <header className="group">
      <InstallButton />
    </header>,
  );
}

function offerInstall(outcome: 'accepted' | 'dismissed') {
  const prompt = vi.fn(async () => {});
  const event = new Event('beforeinstallprompt', { cancelable: true });
  Object.assign(event, { prompt, userChoice: Promise.resolve({ outcome }) });
  act(() => {
    window.dispatchEvent(event);
  });
  return prompt;
}

describe('InstallButton', () => {
  it('is absent where the browser offers no install dialog and there are no steps to show', async () => {
    const { container } = await renderButton();
    expect(container.querySelector('button')).toBeNull();
  });

  it("opens the browser's install dialog once it is offered, and leaves after the app is installed", async () => {
    await renderButton();
    const prompt = offerInstall('accepted');

    fireEvent.click(screen.getByRole('button', { name: common.install.button }));

    expect(prompt).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole('button', { name: common.install.button })).toBeNull());
  });

  it('on an iPhone, opens a sheet with the steps and closes it again', async () => {
    userAgent = IPHONE;
    await renderButton();

    const trigger = screen.getByRole('button', { name: common.install.button });
    fireEvent.click(trigger);

    const sheet = await screen.findByRole('dialog', { name: common.install.sheetTitle });
    const steps = within(sheet).getAllByRole('listitem');
    expect(steps.map((step) => step.textContent)).toEqual(common.install.steps.map((text, i) => `${i + 1}${text}`));
    within(sheet).getByText(common.install.inAppNote);

    fireEvent.click(within(sheet).getByRole('button', { name: common.install.close }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('is absent inside the installed app', async () => {
    userAgent = IPHONE;
    standalone = true;
    const { container } = await renderButton();
    expect(container.querySelector('button')).toBeNull();
  });

  it('keeps its name for screen readers when it shrinks to an icon', async () => {
    userAgent = IPHONE;
    await renderButton();
    const label = screen.getByText(common.install.button);
    expect(label.className).toContain('group-data-[scrolled=true]:sr-only');
  });
});
