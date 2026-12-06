import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { EventForm } from '@/components/admin/EventForm';
import { Button, buttonVariants } from '@/components/common/Button';
import { Card } from '@/components/common/Card';
import { PageShell } from '@/components/common/PageShell';
import { getDb } from '@/db/client';
import { admin } from '@/locales/he/admin';
import { currentYear } from '@/server/admin/changes';
import { cancelEventAction } from '@/server/admin/events/actions';
import { getAdminEvent } from '@/server/admin/events/service';
import { requireAdmin } from '@/server/admin/guard';
import { resolveMunicipality } from '@/server/municipality';

const t = admin.events;
export const metadata: Metadata = { title: t.editMetaTitle, robots: { index: false, follow: false } };

/** One event of the current year: editing, cancelling and restoring. Any other id is not found. */
export default async function AdminEventPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const db = getDb();
  const municipality = await resolveMunicipality(db);
  const event = await getAdminEvent(db, municipality.id, id, new Date());
  if (!event) notFound();
  // There is one: an event is found only within the current year.
  const year = await currentYear(db, municipality.id);
  const cancelled = event.status === 'cancelled';

  return (
    <PageShell back={{ href: '/admin/events', label: t.back }}>
      <div className="grid w-full max-w-phone gap-5.5 self-center">
        <h1 className="text-large-title font-bold">{t.editTitle}</h1>
        {cancelled && <p className="rounded-tile bg-bad-bg px-4 py-3 text-subhead font-semibold text-bad">{t.isCancelled}</p>}
        <Card className="p-4">
          <EventForm
            year={year ? { startsOn: year.startsOn, endsOn: year.endsOn } : undefined}
            editing={{
              id: event.id,
              values: {
                title: event.title,
                startsAt: `${event.date}T${event.startTime}`,
                place: event.place ?? '',
                description: event.description ?? '',
              },
            }}
          />
        </Card>

        {cancelled ? (
          <form action={cancelEventAction} className="grid">
            <input type="hidden" name="eventId" value={event.id} />
            <input type="hidden" name="cancelled" value="false" />
            <Button type="submit" variant="gray">
              {t.restoreEvent}
            </Button>
          </form>
        ) : (
          <details>
            <summary className={`${buttonVariants({ variant: 'gray' })} w-full cursor-pointer list-none`}>
              {t.cancelStep}
            </summary>
            <form action={cancelEventAction} className="grid gap-3 pt-3">
              <input type="hidden" name="eventId" value={event.id} />
              <input type="hidden" name="cancelled" value="true" />
              <p className="text-subhead">{t.cancelWarning}</p>
              <Button type="submit" variant="primary">
                {t.cancelConfirm}
              </Button>
            </form>
          </details>
        )}
      </div>
    </PageShell>
  );
}
