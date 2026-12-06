import type { ReactNode } from 'react';
import { Icon, type IconName } from '@/components/common/Icon';
import { cn } from '@/lib/utils';
import { events as t } from '@/locales/he/events';
import type { PublicEvent } from '@/server/contracts';
import styles from './events.module.css';
import { EventShare } from './EventShare';
import { dayParts } from './format';
import { eventAnchor } from './share-url';

/** A state in words with its icon, so colour is never the only sign. */
function Pill({ icon, tone, children }: { icon: IconName; tone: string; children: string }) {
  return (
    <span
      className={cn(
        'inline-flex min-h-6 items-center gap-1 rounded-[12px] px-[9px] py-[3px] text-caption font-bold',
        tone,
      )}
    >
      <Icon name={icon} className="size-[13px]" />
      {children}
    </span>
  );
}

/** One line of detail behind an icon; the label is for those who do not see the icon. */
function Detail({ icon, label, children }: { icon: IconName; label: string; children: ReactNode }) {
  return (
    <p className="flex items-start gap-1.5 text-subhead leading-[1.35] text-label-2">
      <Icon name={icon} className="mt-[2px] size-[15px] text-label-3" />
      <span className="min-w-0 wrap-break-word">
        <span className="sr-only">{label}</span>
        {children}
      </span>
    </p>
  );
}

type EventRowProps = {
  event: PublicEvent;
  /** The soonest event that is on: its date tile is filled and ringed. */
  next?: boolean | undefined;
  /** The calendars show the description; the home leaves it out. */
  withDescription?: boolean | undefined;
  still?: boolean | undefined;
};

/**
 * One event as one list item: the date tile (the row's `<time>`), the title, when and where, and in words whether
 * it was cancelled or changed. Not a link: there is no event page.
 */
export function EventRow({ event, next = false, withDescription = false, still = false }: EventRowProps) {
  const day = dayParts(event.date);
  const cancelled = event.status === 'cancelled';

  return (
    <li
      id={eventAnchor(event.id)}
      // A shared link lands here: focusable so that it can take focus, and scrolled clear of the top bar.
      tabIndex={-1}
      data-event-row=""
      className={cn(
        'scroll-mt-24 outline-none target:bg-sun-soft focus-visible:bg-sun-soft',
        'relative flex items-start gap-3 px-4 py-3.5',
        // The hairline starts past the date tile.
        'not-first:before:absolute not-first:before:start-20 not-first:before:end-0 not-first:before:top-0 not-first:before:h-[0.5px] not-first:before:bg-separator',
      )}
    >
      <time
        dateTime={`${event.date}T${event.startTime}`}
        className={cn(
          styles.leaf,
          next && styles.next,
          still && styles.still,
          'relative grid min-h-14 w-13 shrink-0 content-center justify-items-center rounded-tile py-1 leading-[1.1]',
          next ? 'bg-events text-white' : 'bg-fill-2',
        )}
      >
        <span
          aria-hidden="true"
          className={cn('text-caption font-bold', !next && (cancelled || event.past ? 'text-label-3' : 'text-bad'))}
        >
          {day.month}
        </span>
        <span aria-hidden="true" className="text-[1.5rem] font-bold">
          {day.day}
        </span>
        <span className="sr-only">{day.full}</span>
      </time>
      <div className="grid min-w-0 flex-1 gap-0.5">
        <h3
          className={cn(
            'text-body leading-[1.3] font-semibold text-balance wrap-break-word',
            cancelled && 'text-label-3 line-through',
          )}
        >
          {event.title}
        </h3>
        <Detail icon="clock" label={t.timeLabel}>
          {day.weekday} · {event.startTime}
        </Detail>
        {event.place !== null && (
          <Detail icon="pin" label={t.placeLabel}>
            {event.place}
          </Detail>
        )}
        {withDescription && event.description !== null && (
          <p className="mt-1 max-w-[62ch] text-subhead leading-normal wrap-break-word whitespace-pre-line text-label-2">
            {event.description}
          </p>
        )}
        {event.status !== 'scheduled' && (
          <p className="mt-1.5 flex flex-wrap gap-1.5">
            {cancelled ? (
              <Pill icon="x" tone="bg-bad-bg text-bad">
                {t.cancelled}
              </Pill>
            ) : (
              <Pill icon="retry" tone="bg-tint-soft text-tint-ink">
                {t.changed}
              </Pill>
            )}
          </p>
        )}
      </div>
      <EventShare eventId={event.id} title={event.title} />
    </li>
  );
}
