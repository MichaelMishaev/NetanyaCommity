import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { ProtocolForm } from './ProtocolForm';

// Rulings 1 and 2 after review: what the tab keeps of a typed protocol. Synthetic data only.
const STORED = 'הטקסט השמור';
const TYPED = 'טקסט ארוך שהוקלד ועדיין לא נשמר';
const OFFER = 'שחזור הטקסט שלא נשמר';
const SHOW = 'להציג לציבור';

type Props = Partial<Parameters<typeof ProtocolForm>[0]>;

/** One page load of the form. */
function open(props: Props = {}) {
  const view = render(
    <ProtocolForm
      protocolId="protocol-for-test"
      title="כותרת"
      date="2026-11-10"
      body={STORED}
      visible={false}
      version={1}
      file={null}
      refused={null}
      saved={null}
      {...props}
    />,
  );
  const text = () => view.container.querySelector('textarea') as HTMLTextAreaElement;
  const show = () => screen.getByRole('checkbox', { name: SHOW }) as HTMLInputElement;
  /** What the browser would send as `visible`. */
  const sent = () => new FormData(view.container.querySelector('form') as HTMLFormElement).getAll('visible');
  const offer = () => screen.queryByRole('button', { name: OFFER });
  return { ...view, text, show, sent, offer };
}

/** Types, turns the visibility over (a hidden one to shown, by default), sends and leaves the page. */
function send(typed = TYPED, version = 1, visible = false) {
  const page = open({ version, visible });
  fireEvent.change(page.text(), { target: { value: typed } });
  fireEvent.click(page.show());
  fireEvent.submit(page.container.querySelector('form') as HTMLFormElement);
  page.unmount();
}

beforeEach(() => {
  sessionStorage.clear();
});

describe('the visibility checkbox (D-039)', () => {
  it('is the only choice, and is unchecked for a new protocol: nothing is sent, which hides', () => {
    const page = open({ version: null, body: '' });
    expect(screen.queryAllByRole('radio')).toEqual([]);
    expect(screen.getAllByRole('checkbox')).toEqual([page.show()]);
    expect(page.show().name).toBe('visible');
    expect(page.show().value).toBe('true');
    expect(page.show().checked).toBe(false);
    expect(page.sent()).toEqual([]);
  });

  it('sends visible=true, once, only when checked', () => {
    const page = open();
    fireEvent.click(page.show());
    expect(page.sent()).toEqual(['true']);
    fireEvent.click(page.show());
    expect(page.sent()).toEqual([]);
  });

  it.each([false, true])('starts as stored (%s)', (visible) => {
    const page = open({ visible });
    expect(page.show().checked).toBe(visible);
    expect(page.sent()).toEqual(visible ? ['true'] : []);
  });
});

describe('after a refused save', () => {
  it.each([false, true])('a conflict restores only the text; visibility stays the stored one (%s)', (visible) => {
    send();
    // Someone else saved meanwhile, with the other visibility than the one sent when `visible` is false.
    const page = open({ body: 'שינוי של מישהו אחר', visible, version: 2, refused: 'conflict' });
    expect(page.text().value).toBe(TYPED);
    expect(page.show().checked).toBe(visible);
  });

  it('a conflict does not apply a sent "hide" to the stored choice either', () => {
    send(TYPED, 1, true);
    const page = open({ visible: true, version: 2, refused: 'conflict' });
    expect(page.text().value).toBe(TYPED);
    expect(page.show().checked).toBe(true);
  });

  it('another refusal restores the text and the choice', () => {
    send();
    const page = open({ refused: 'other' });
    expect(page.text().value).toBe(TYPED);
    expect(page.show().checked).toBe(true);
    expect(page.sent()).toEqual(['true']);
  });

  // Otherwise sending again would publish what the admin had just chosen to hide.
  it('another refusal unchecks a visible protocol that was being hidden', () => {
    send(TYPED, 1, true);
    const page = open({ visible: true, refused: 'other' });
    expect(page.text().value).toBe(TYPED);
    expect(page.show().checked).toBe(false);
    expect(page.sent()).toEqual([]);
  });

  it.each(['conflict', 'other'] as const)('%s: the text is still kept on a later visit', (refused) => {
    send();
    open({ refused }).unmount();
    expect(open().offer()).not.toBeNull();
  });
});

describe('opening the page with neither saved nor error', () => {
  it('offers the unsaved text and applies it only when asked, without the visibility', () => {
    send();
    const page = open();
    expect(page.text().value).toBe(STORED);
    expect(page.show().checked).toBe(false);
    const button = page.offer();
    expect(button).not.toBeNull();
    fireEvent.click(button as HTMLElement);
    expect(page.text().value).toBe(TYPED);
    expect(page.show().checked).toBe(false);
  });

  it('applying the offered text leaves a visible protocol visible', () => {
    send(TYPED, 1, true);
    const page = open({ visible: true });
    fireEvent.click(page.offer() as HTMLElement);
    expect(page.text().value).toBe(TYPED);
    expect(page.show().checked).toBe(true);
  });

  it('keeps the draft until there is proof, however often the page is opened', () => {
    send();
    open().unmount();
    open().unmount();
    expect(open().offer()).not.toBeNull();
  });

  it('offers nothing without a draft', () => {
    expect(open().offer()).toBeNull();
  });

  it('offers nothing when the draft is what is stored', () => {
    send(STORED);
    expect(open().offer()).toBeNull();
  });
});

describe('proof of success', () => {
  it('saved=<new version> deletes the draft', () => {
    send();
    const done = open({ body: TYPED, visible: true, version: 2, saved: 2 });
    expect(done.offer()).toBeNull();
    done.unmount();
    // A later change by someone else does not bring the old text back.
    const later = open({ body: 'שינוי מאוחר', version: 3 });
    expect(later.offer()).toBeNull();
    expect(later.text().value).toBe('שינוי מאוחר');
  });

  it('an old saved address is no proof for a text sent later', () => {
    // Sent from version 2 and lost on the way; the tab then returns to the address of the save before it.
    send(TYPED, 2);
    open({ version: 2, saved: 2 }).unmount();
    expect(open({ version: 2 }).offer()).not.toBeNull();
  });
});
