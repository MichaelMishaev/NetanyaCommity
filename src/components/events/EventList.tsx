import type { PublicEvent } from '@/server/contracts';
import { EventRow } from './EventRow';

type EventListProps = {
  events: readonly PublicEvent[];
  /** Marks the soonest event that is not cancelled; only for a list of upcoming events. */
  markNext?: boolean | undefined;
  withDescription?: boolean | undefined;
  /** No scroll-driven motion: for rows that appear on a tap and must be readable at once (the home's calendar). */
  still?: boolean | undefined;
};

/** Events in the order given, inside a `Card`; each row rises as it scrolls into view. */
export function EventList({ events, markNext = false, withDescription, still = false }: EventListProps) {
  const nextId = markNext ? events.find((event) => event.status !== 'cancelled')?.id : undefined;
  return (
    <div className={still ? undefined : 'rise-rows'}>
      <ul className="list-none">
        {events.map((event) => (
          <EventRow key={event.id} event={event} next={event.id === nextId} withDescription={withDescription} still={still} />
        ))}
      </ul>
    </div>
  );
}
