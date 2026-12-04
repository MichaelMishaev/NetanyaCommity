import type { PublicEvent } from '@/server/contracts';
import { EventRow } from './EventRow';

type EventListProps = {
  events: readonly PublicEvent[];
  /** Marks the soonest event that is not cancelled; only for a list of upcoming events. */
  markNext?: boolean | undefined;
  withDescription?: boolean | undefined;
};

/** Events in the order given, inside a `Card`; each row rises as it scrolls into view. */
export function EventList({ events, markNext = false, withDescription }: EventListProps) {
  const nextId = markNext ? events.find((event) => event.status !== 'cancelled')?.id : undefined;
  return (
    <div className="rise-rows">
      <ul className="list-none">
        {events.map((event) => (
          <EventRow key={event.id} event={event} next={event.id === nextId} withDescription={withDescription} />
        ))}
      </ul>
    </div>
  );
}
