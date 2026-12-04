import type { Metadata } from 'next';
import Link from 'next/link';
import { day } from '@/components/admin/day';
import { LinkButton } from '@/components/common/Button';
import { Card } from '@/components/common/Card';
import { PageShell } from '@/components/common/PageShell';
import { Section } from '@/components/common/Section';
import { getDb } from '@/db/client';
import { admin } from '@/locales/he/admin';
import { currentYear } from '@/server/admin/changes';
import { listAdminEvents } from '@/server/admin/events/service';
import { requireAdmin } from '@/server/admin/guard';
import type { AdminEvent } from '@/server/contracts';
import { resolveMunicipality } from '@/server/municipality';

const t = admin.events;

export const metadata: Metadata = { title: t.metaTitle, robots: { index: false, follow: false } };

function EventList({ events }: { events: readonly AdminEvent[] }) {
  return (
    <Card>
      <ul className="list-none divide-y divide-separator">
        {events.map((event) => (
          <li key={event.id} className="px-4 py-2">
            <Link
              href={`/admin/events/${event.id}`}
              className="press flex min-h-11 max-w-full min-w-11 items-center text-body font-semibold wrap-anywhere text-tint-ink"
            >
              {event.title}
            </Link>
            <p className="text-subhead wrap-anywhere text-label-3">
              <time dateTime={`${event.date}T${event.startTime}`}>{day(event.date)}</time>
              {' · '}
              <span dir="ltr">{event.startTime}</span>
              {event.place !== null && ` · ${event.place}`}
            </p>
            {event.status !== 'scheduled' && (
              <p className="text-subhead font-semibold">{event.status === 'cancelled' ? t.cancelled : t.changed}</p>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** The admin's events of the current year: the upcoming ones, then the past ones. */
export default async function AdminEventsPage() {
  await requireAdmin();
  const db = getDb();
  const municipality = await resolveMunicipality(db);
  const year = await currentYear(db, municipality.id);
  const events = await listAdminEvents(db, municipality.id, new Date());
  const upcoming = events.filter((event) => !event.past);
  const past = events.filter((event) => event.past);

  return (
    <PageShell back={{ href: '/admin', label: admin.home.title }}>
      <div className="grid w-full max-w-tablet gap-5.5 self-center">
        <h1 className="text-large-title font-bold">{t.title}</h1>
        <LinkButton href="/admin/events/new" variant="primary">
          {t.add}
        </LinkButton>

        {!year && (
          <Card className="p-4">
            <p>{t.noYear}</p>
          </Card>
        )}
        {upcoming.length > 0 ? (
          <EventList events={upcoming} />
        ) : (
          year && (
            <Card className="p-4">
              <p>{past.length > 0 ? t.noUpcoming : t.empty}</p>
            </Card>
          )
        )}

        {past.length > 0 && (
          <Section id="past-events" title={t.pastTitle}>
            <EventList events={past} />
          </Section>
        )}
      </div>
    </PageShell>
  );
}
