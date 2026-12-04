import { Card } from '@/components/common/Card';
import { EmptyState } from '@/components/common/EmptyState';
import { Section } from '@/components/common/Section';
import { events as t } from '@/locales/he/events';
import type { PublicEvent } from '@/server/contracts';
import { EventList } from './EventList';

/**
 * One calendar: the upcoming events soonest first, then the past ones, newest first. `events` comes as
 * `listPublicEvents` gives it, by start time.
 */
export function EventCalendar({ events }: { events: readonly PublicEvent[] }) {
  if (events.length === 0) {
    return (
      <Card>
        <EmptyState icon="calendar" title={t.empty} text={t.emptyText} />
      </Card>
    );
  }
  const upcoming = events.filter((event) => !event.past);
  const past = events.filter((event) => event.past).reverse();
  return (
    <>
      <Section id="upcoming" title={t.upcoming} count={upcoming.length > 0 ? upcoming.length : undefined}>
        <Card>
          {upcoming.length > 0 ? (
            <EventList events={upcoming} markNext withDescription />
          ) : (
            <p className="p-4 text-subhead text-label-2">{t.noUpcoming}</p>
          )}
        </Card>
      </Section>
      {past.length > 0 && (
        <Section id="past" title={t.past} count={past.length}>
          <Card>
            <EventList events={past} withDescription />
          </Card>
        </Section>
      )}
    </>
  );
}
