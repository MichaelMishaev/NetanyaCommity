'use client';

import { useActionState } from 'react';
import { Button } from '@/components/common/Button';
import { admin } from '@/locales/he/admin';
import { addEventAction, updateEventAction, type EventFormState } from '@/server/admin/events/actions';
import { EVENT_LIMITS, type EventInput } from '@/server/contracts';
import { eventError } from './event-errors';
import { TextAreaField } from './TextAreaField';
import { TextField } from './TextField';

const t = admin.events;
const IDLE: EventFormState = { status: 'idle' };
const EMPTY: EventInput = { title: '', startsAt: '', place: '', description: '' };

/** Adds an event, or edits one when `editing` is given. Typed values stay when the server refuses them. */
export function EventForm({
  year,
  editing,
}: {
  /** The current academic year: the only dates an event may have. */
  year?: { startsOn: string; endsOn: string } | undefined;
  editing?: { id: string; values: EventInput } | undefined;
}) {
  const [state, action, pending] = useActionState(editing ? updateEventAction : addEventAction, IDLE);
  const values = state.status === 'invalid' ? state.values : (editing?.values ?? EMPTY);
  const errors = state.status === 'invalid' ? state.errors : {};

  return (
    <form action={action} noValidate className="grid gap-4">
      {editing && <input type="hidden" name="eventId" value={editing.id} />}
      <TextField
        label={t.eventTitle}
        name="title"
        defaultValue={values.title}
        autoComplete="off"
        error={eventError(errors.title, EVENT_LIMITS.title)}
      />
      {/* One control for date and time, with the phone's own picker (D-040). */}
      <TextField
        label={t.when}
        name="startsAt"
        type="datetime-local"
        min={year && `${year.startsOn}T00:00`}
        max={year && `${year.endsOn}T23:59`}
        defaultValue={values.startsAt}
        error={eventError(errors.startsAt)}
      />
      <TextField
        label={t.place}
        name="place"
        defaultValue={values.place}
        autoComplete="off"
        error={eventError(errors.place, EVENT_LIMITS.place)}
      />
      <TextAreaField
        label={t.description}
        name="description"
        defaultValue={values.description}
        error={eventError(errors.description, EVENT_LIMITS.description)}
      />
      <Button type="submit" variant="primary" disabled={pending}>
        {t.save}
      </Button>
    </form>
  );
}
