import { Card } from '@/components/common/Card';
import { Section } from '@/components/common/Section';
import { EventList } from '@/components/events/EventList';
import { events as t } from '@/locales/he/events';
import type { PublicEvent } from '@/server/contracts';

export const EVENTS_ID = 'events';

/** The home shows the next few only (design.md §7); `/events` has them all. */
const SHOWN = 3;

/**
 * The home's events (PRD §4, D-028, D-040): the next three upcoming events, the soonest marked, and a link to all
 * of them. `events` comes as `listPublicEvents` gives it, soonest first. With no events at all the section is not rendered, and "בקרוב באתר" keeps its events row.
 */
export function EventsView({ events }: { events: readonly PublicEvent[] }) {
  if (events.length === 0) return null;
  const upcoming = events.filter((event) => !event.past).slice(0, SHOWN);
  return (
    <Section id={EVENTS_ID} title={t.title} action={{ href: '/events', label: t.allEvents }}>
      <Card>
        {upcoming.length > 0 ? (
          <EventList events={upcoming} markNext />
        ) : (
          <p className="p-4 text-subhead text-label-2">{t.noUpcoming}</p>
        )}
      </Card>
    </Section>
  );
}
