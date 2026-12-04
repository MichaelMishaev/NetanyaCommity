'use server';

import { revalidatePath } from 'next/cache';
import { notFound, redirect } from 'next/navigation';
import { getDb } from '@/db/client';
import type { EventErrors, EventInput, EventResult } from '../../contracts';
import { resolveMunicipality } from '../../municipality';
import { flashSaved } from '../../saved-flash';
import { requireAdmin } from '../guard';
import { addEvent, setEventCancelled, updateEvent } from './service';

/**
 * The admin's writes to events. Each one checks the session before it reads anything: the page
 * that shows the form does not protect the action. The municipality always comes from the server.
 */

/** `addEventAction` and `updateEventAction`. A refused form keeps what was typed. */
export type EventFormState = { status: 'idle' } | { status: 'invalid'; errors: EventErrors; values: EventInput };

const LIST = '/admin/events';

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === 'string' ? value : '';
}

function eventValues(formData: FormData): EventInput {
  return {
    title: text(formData, 'title'),
    startsAt: text(formData, 'startsAt'),
    place: text(formData, 'place'),
    description: text(formData, 'description'),
  };
}

async function scope() {
  const db = getDb();
  const { id } = await resolveMunicipality(db);
  return { db, municipalityId: id };
}

/** On success, to `target` once the public pages show the change; an event no longer there is not found. */
async function done(result: EventResult, target: string): Promise<never> {
  if (!result.ok) notFound();
  revalidatePath('/');
  revalidatePath('/events');
  await flashSaved();
  redirect(target);
}

function invalid(result: EventResult): EventErrors | null {
  return !result.ok && result.reason === 'invalid' ? result.errors : null;
}

export async function addEventAction(_prev: EventFormState, formData: FormData): Promise<EventFormState> {
  await requireAdmin();
  const values = eventValues(formData);
  const { db, municipalityId } = await scope();
  const result = await addEvent(db, municipalityId, values);
  const errors = invalid(result);
  return errors ? { status: 'invalid', errors, values } : done(result, LIST);
}

export async function updateEventAction(_prev: EventFormState, formData: FormData): Promise<EventFormState> {
  await requireAdmin();
  const eventId = text(formData, 'eventId');
  const values = eventValues(formData);
  const { db, municipalityId } = await scope();
  const result = await updateEvent(db, municipalityId, eventId, values);
  const errors = invalid(result);
  return errors ? { status: 'invalid', errors, values } : done(result, LIST);
}

export async function cancelEventAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const cancelled = text(formData, 'cancelled');
  if (cancelled !== 'true' && cancelled !== 'false') return;
  const { db, municipalityId } = await scope();
  await done(await setEventCancelled(db, municipalityId, text(formData, 'eventId'), cancelled === 'true'), LIST);
}
