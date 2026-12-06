import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { events as t } from '@/locales/he/events';
import { EventShare } from './EventShare';
import { FocusSharedEvent } from './FocusSharedEvent';
import { eventUrl } from './share-url';

const ID = '30000000-0000-4000-8000-000000000001';
const LINK = `${window.location.origin}/events#event-${ID}`;
let share: ((data: ShareData) => Promise<void>) | undefined;
let writeText: (text: string) => Promise<void>;

beforeEach(() => {
  share = undefined;
  writeText = vi.fn(async () => {});
  Object.defineProperty(window.navigator, 'share', { configurable: true, get: () => share });
  Object.defineProperty(window.navigator, 'clipboard', { configurable: true, get: () => ({ writeText }) });
});

afterEach(() => {
  Reflect.deleteProperty(window.navigator, 'share');
  Reflect.deleteProperty(window.navigator, 'clipboard');
  window.location.hash = '';
});

describe('EventShare', () => {
  it('builds the link to the events page on one event', () => {
    expect(eventUrl('https://example.test', ID)).toBe(`https://example.test/events#event-${ID}`);
  });

  it('opens the share sheet with the event link when the device has one', async () => {
    share = vi.fn(async () => {});
    render(<EventShare eventId={ID} title="אסיפה" />);
    fireEvent.click(screen.getByRole('button', { name: `${t.share}: אסיפה` }));
    await waitFor(() => expect(share).toHaveBeenCalledWith({ title: 'אסיפה', url: LINK }));
  });

  it('copies the link otherwise, and says so', async () => {
    render(<EventShare eventId={ID} title="אסיפה" />);
    fireEvent.click(screen.getByRole('button'));
    expect(await screen.findByText(t.shareCopied)).toBeTruthy();
    expect(writeText).toHaveBeenCalledWith(LINK);
  });

  it('says when copying failed', async () => {
    writeText = vi.fn(async () => {
      throw new Error('denied');
    });
    render(<EventShare eventId={ID} title="אסיפה" />);
    fireEvent.click(screen.getByRole('button'));
    expect(await screen.findByText(t.shareFailed)).toBeTruthy();
  });
});

describe('FocusSharedEvent', () => {
  it('puts focus on the row the link names', () => {
    Element.prototype.scrollIntoView = vi.fn();
    window.location.hash = `#event-${ID}`;
    render(
      <>
        <li id={`event-${ID}`} tabIndex={-1} />
        <FocusSharedEvent />
      </>,
    );
    expect(document.activeElement?.id).toBe(`event-${ID}`);
  });
});
