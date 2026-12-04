'use client';

import { useSyncExternalStore } from 'react';
import { TextAreaField } from '@/components/admin/TextAreaField';
import { Card } from '@/components/common/Card';
import { protocols } from '@/locales/he/protocols';
import { comparable, readDraft } from './draft';

// Read once the page is in the browser; nothing else writes it while the page is open.
const subscribe = () => () => {};

/**
 * The text of an unsaved protocol when there is no form to put it back in (the meeting was cancelled meanwhile):
 * to read and copy. Renders nothing without a kept text that differs from the stored one.
 */
export function RefusedDraft({ eventId, stored }: { eventId: string; stored: string }) {
  const body = useSyncExternalStore(
    subscribe,
    () => readDraft(eventId)?.body ?? '',
    () => '',
  );
  if (!comparable(body) || comparable(body) === comparable(stored)) return null;
  return (
    <Card className="p-4">
      <TextAreaField label={protocols.admin.unsavedText} name="unsaved" rows={14} value={body} readOnly />
    </Card>
  );
}
