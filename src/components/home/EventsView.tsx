import { Card } from '@/components/common/Card';
import { Section } from '@/components/common/Section';
import { HomeCalendar } from '@/components/events/HomeCalendar';
import { events as t } from '@/locales/he/events';
import type { PublicEvent } from '@/server/contracts';

export const EVENTS_ID = 'events';

/**
 * The home's events (PRD §4, D-028, D-045): a calendar of all the year's events with the selected day's under it,
 * and a link to the full list. `events` comes as `listPublicEvents` gives it, soonest first; `today` is the day in
 * Israel. Cancelled events are left out (the full list still shows them). With no event that is still on, today or
 * later, the section is not rendered, and "בקרוב באתר" keeps its events row.
 */
export function EventsView({ events: all, today }: { events: readonly PublicEvent[]; today: string }) {
  const events = all.filter((event) => event.status !== 'cancelled');
  if (!events.some((event) => event.date >= today)) return null;
  return (
    <Section id={EVENTS_ID} title={t.title} action={{ href: '/events', label: t.allEvents }}>
      <Card className="overflow-hidden">
        <HomeCalendar events={events} today={today} />
      </Card>
    </Section>
  );
}
