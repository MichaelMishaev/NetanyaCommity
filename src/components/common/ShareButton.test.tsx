import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { common } from '@/locales/he/common';
import { ShareButton } from './ShareButton';

const t = common.share;
const SITE = `${window.location.origin}/`;

let standalone = true;
let share: ((data: ShareData) => Promise<void>) | undefined;
let writeText: (text: string) => Promise<void>;

beforeEach(() => {
  standalone = true;
  share = undefined;
  writeText = vi.fn(async () => {});
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: standalone && query === '(display-mode: standalone)' }));
  Object.defineProperty(window.navigator, 'share', { configurable: true, get: () => share });
  Object.defineProperty(window.navigator, 'clipboard', { configurable: true, get: () => ({ writeText }) });
});

afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(window.navigator, 'share');
  Reflect.deleteProperty(window.navigator, 'clipboard');
});

async function openSheet() {
  render(<ShareButton />);
  fireEvent.click(screen.getByRole('button', { name: t.button }));
  return within(await screen.findByRole('dialog', { name: t.sheetTitle }));
}

describe('ShareButton', () => {
  it('is absent in a browser tab, which has a share button of its own', () => {
    standalone = false;
    const { container } = render(<ShareButton />);
    expect(container.querySelector('button')).toBeNull();
  });

  it('in the installed app, sends the app\'s link and nothing else by WhatsApp', async () => {
    const sheet = await openSheet();
    const link = sheet.getByRole('link', { name: t.whatsapp });
    const href = new URL(link.getAttribute('href') ?? '');
    expect(href.origin + href.pathname).toBe('https://wa.me/');
    expect(href.searchParams.get('text')).toBe(SITE);
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('copies the address and says so', async () => {
    const sheet = await openSheet();
    fireEvent.click(sheet.getByRole('button', { name: t.copy }));
    await waitFor(() => expect(sheet.getByRole('status').textContent).toBe(t.copied));
    expect(writeText).toHaveBeenCalledWith(SITE);
  });

  it('shows the address to copy by hand when copying fails', async () => {
    writeText = vi.fn(async () => {
      throw new Error('denied');
    });
    const sheet = await openSheet();
    fireEvent.click(sheet.getByRole('button', { name: t.copy }));
    await waitFor(() => expect(sheet.getByRole('status').textContent).toContain(t.copyFailed));
    expect(sheet.getByText(SITE).getAttribute('dir')).toBe('ltr');
  });

  it("opens the phone's share menu where there is one, and stays quiet when it is dismissed", async () => {
    share = vi.fn(async () => {
      throw new DOMException('cancelled', 'AbortError');
    });
    const sheet = await openSheet();
    fireEvent.click(sheet.getByRole('button', { name: t.more }));
    expect(share).toHaveBeenCalledWith({ url: SITE });
    await waitFor(() => expect(sheet.getByRole('status').textContent).toBe(''));
  });

  it('offers no "more options" where the device has no share menu', async () => {
    const sheet = await openSheet();
    expect(sheet.queryByRole('button', { name: t.more })).toBeNull();
  });
});
