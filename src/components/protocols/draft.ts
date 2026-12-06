import { removeInvisible } from '@/lib/name-key';

/**
 * What was sent of a protocol, kept in this tab until a save is proven to have succeeded: a refused or
 * lost save comes back as a new page with the stored values, and a long typed text must not be lost. A chosen file
 * cannot be kept. `version` is the one the form was showing, 0 for a new protocol. `key` is the protocol's id, or `new`.
 */
export type Draft = { title: string; date: string; body: string; visible: 'true' | 'false'; version: number };

/** The text as the server would store it (`parseProtocolBody`), to tell whether two texts differ. */
export function comparable(body: string): string {
  return removeInvisible(body)
    .replace(/(?![\t\n\r])\p{Cc}/gu, '')
    .replace(/\r\n?/g, '\n')
    .trim();
}

const storageKey = (key: string) => `protocol-draft:${key}`;

// Storage can be unavailable (private mode, blocked, full): the form then works as it does without JavaScript.
export function writeDraft(key: string, draft: Draft): void {
  try {
    sessionStorage.setItem(storageKey(key), JSON.stringify(draft));
  } catch {
    // Nothing to keep it in.
  }
}

export function readDraft(key: string): Draft | null {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(storageKey(key)) ?? 'null');
    if (typeof value !== 'object' || value === null || !('body' in value) || !('visible' in value)) return null;
    const { body, visible } = value;
    if (typeof body !== 'string' || (visible !== 'true' && visible !== 'false')) return null;
    const title = 'title' in value && typeof value.title === 'string' ? value.title : '';
    const date = 'date' in value && typeof value.date === 'string' ? value.date : '';
    const version = 'version' in value && typeof value.version === 'number' ? value.version : 0;
    return { title, date, body, visible, version };
  } catch {
    return null;
  }
}

export function removeDraft(key: string): void {
  try {
    sessionStorage.removeItem(storageKey(key));
  } catch {
    // Nothing was kept.
  }
}
