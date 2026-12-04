import { removeInvisible } from '@/lib/name-key';

/**
 * What was sent of a meeting's protocol, kept in this tab until a save is proven to have succeeded: a refused or
 * lost save comes back as a new page with the stored values, and a long typed text must not be lost. A chosen file
 * cannot be kept. `version` is the one the form was showing, 0 for a new protocol.
 */
export type Draft = { body: string; visible: 'true' | 'false'; version: number };

/** The text as the server would store it (`parseProtocolBody`), to tell whether two texts differ. */
export function comparable(body: string): string {
  return removeInvisible(body)
    .replace(/(?![\t\n\r])\p{Cc}/gu, '')
    .replace(/\r\n?/g, '\n')
    .trim();
}

const key = (eventId: string) => `protocol-draft:${eventId}`;

// Storage can be unavailable (private mode, blocked, full): the form then works as it does without JavaScript.
export function writeDraft(eventId: string, draft: Draft): void {
  try {
    sessionStorage.setItem(key(eventId), JSON.stringify(draft));
  } catch {
    // Nothing to keep it in.
  }
}

export function readDraft(eventId: string): Draft | null {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(key(eventId)) ?? 'null');
    if (typeof value !== 'object' || value === null || !('body' in value) || !('visible' in value)) return null;
    const { body, visible } = value;
    if (typeof body !== 'string' || (visible !== 'true' && visible !== 'false')) return null;
    const version = 'version' in value && typeof value.version === 'number' ? value.version : 0;
    return { body, visible, version };
  } catch {
    return null;
  }
}

export function removeDraft(eventId: string): void {
  try {
    sessionStorage.removeItem(key(eventId));
  } catch {
    // Nothing was kept.
  }
}
