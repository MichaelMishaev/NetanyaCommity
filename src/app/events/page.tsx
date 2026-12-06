import type { Metadata } from 'next';
import { connection } from 'next/server';
import { PageShell } from '@/components/common/PageShell';
import { loadEvents } from '@/components/events/data';
import { EventCalendar } from '@/components/events/EventCalendar';
import { FocusSharedEvent } from '@/components/events/FocusSharedEvent';
import { EventsLoadError } from '@/components/events/EventsLoadError';
import { events as t } from '@/locales/he/events';

export const metadata: Metadata = { title: t.meta.list, description: t.intro };

const BACK = { href: '/', label: t.backHome };

/** The year's events: upcoming, then past. Public, read per request. */
export default async function EventsPage() {
  await connection();
  const state = await loadEvents();
  if (state.kind !== 'ok') return <EventsLoadError back={BACK} />;

  return (
    <PageShell back={BACK}>
      <div className="grid gap-3">
        <h1 className="text-large-title font-bold">{t.title}</h1>
        <p className="max-w-[62ch] text-subhead leading-[1.55] text-label-2">{t.intro}</p>
      </div>
      <FocusSharedEvent />
      <EventCalendar events={state.data} />
    </PageShell>
  );
}
