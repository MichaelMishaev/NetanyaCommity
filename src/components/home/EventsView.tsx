import { Card } from '@/components/common/Card';
import { Section } from '@/components/common/Section';
import { HomeCalendar } from '@/components/events/HomeCalendar';
import { events as t } from '@/locales/he/events';
import type { PublicEvent } from '@/server/contracts';

export const EVENTS_ID = 'events';

/**
 * The home's events (PRD §4, D-028, D-045): a calendar of all the year's events with the selected day's under it,
 * and a link to the full list. `events` comes as `listPublicEvents` gives it, soonest first; `today` is the day in
 * Israel. With no events at all the section is not rendered, and "בקרוב באתר" keeps its events row.
 */
export function EventsView({ events, today }: { events: readonly PublicEvent[]; today: string }) {
  if (events.length === 0) return null;
  return (
    <Section id={EVENTS_ID} title={t.title} action={{ href: '/events', label: t.allEvents }}>
      <Card className="overflow-hidden">
        <HomeCalendar events={events} today={today} />
      </Card>
    </Section>
  );
}
