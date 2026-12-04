'use client';

import { useState } from 'react';
import { Icon } from '@/components/common/Icon';
import { cn } from '@/lib/utils';
import { events as t } from '@/locales/he/events';
import type { PublicEvent } from '@/server/contracts';
import { calendarMonths, dayInMonth, initialDay, monthCells, nextEvent } from './calendar';
import { EventList } from './EventList';
import { dayAndMonth, monthTitle } from './format';

const arrow = 'press grid size-11 shrink-0 place-items-center rounded-full bg-fill aria-disabled:opacity-30';
/** More events than this on one day show as this many dots; the day's name still says the number. */
const DOTS = 3;

/** One month with the days that have events marked, and under it the events of the day selected. */
export function HomeCalendar({ events, today }: { events: readonly PublicEvent[]; today: string }) {
  const [selected, setSelected] = useState(() => initialDay(today, events));
  const month = selected.slice(0, 7);
  const months = calendarMonths(today, events);
  const at = months.indexOf(month);
  const onDay = (date: string) => events.filter((event) => event.date === date);
  const shown = onDay(selected);
  const nextId = nextEvent(events)?.id;

  // The arrows stay focusable at the ends (`aria-disabled`), so that a keyboard user is not thrown out of the page.
  const goTo = (target: string | undefined) => {
    if (target !== undefined) setSelected(dayInMonth(target, events));
  };

  return (
    <>
      <div className="px-1 py-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          {/* The row runs right to left: "previous" is first, and its arrow points right. */}
          <button type="button" className={arrow} aria-label={t.previousMonth} aria-disabled={at <= 0} onClick={() => goTo(months[at - 1])}>
            <Icon name="chevron" className="size-5 rotate-180" />
          </button>
          <p aria-live="polite" className="text-body font-bold">
            {monthTitle(month)}
          </p>
          <button type="button" className={arrow} aria-label={t.nextMonth} aria-disabled={at >= months.length - 1} onClick={() => goTo(months[at + 1])}>
            <Icon name="chevron" className="size-5" />
          </button>
        </div>
        <div className="grid grid-cols-7 gap-y-0.5 text-center">
          {t.weekdays.map((weekday) => (
            <span key={weekday} aria-hidden="true" className="py-1 text-caption text-label-3">
              {weekday}
            </span>
          ))}
          {monthCells(month).map((date, index) => {
            if (date === null) return <span key={index} />;
            const count = onDay(date).length;
            const isSelected = date === selected;
            return (
              <button
                key={date}
                type="button"
                aria-label={t.dayName(dayAndMonth(date), count)}
                aria-pressed={isSelected}
                aria-current={date === today ? 'date' : undefined}
                onClick={() => setSelected(date)}
                className={cn(
                  'flex h-11 min-w-0 flex-col items-center justify-center gap-0.5 rounded-tile text-subhead tabular-nums',
                  count > 0 && 'bg-sun-soft font-bold text-sun-ink',
                  date === today && 'inset-ring-2 inset-ring-tint',
                  isSelected && 'bg-tint font-bold text-white',
                )}
              >
                {Number(date.slice(8))}
                <span aria-hidden="true" className="flex h-[5px] gap-0.5">
                  {Array.from({ length: Math.min(count, DOTS) }, (_, dot) => (
                    <span key={dot} className={cn('size-[5px] rounded-full', isSelected ? 'bg-white' : 'bg-events')} />
                  ))}
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <div aria-live="polite" className="border-t-[0.5px] border-separator">
        {shown.length > 0 ? (
          // Keyed by the day, so that one day's rows are never reused for another's.
          <EventList key={selected} still events={shown} markNext={shown.some((event) => event.id === nextId)} />
        ) : (
          <p className="p-4 text-subhead text-label-2">{t.noneThatDay}</p>
        )}
      </div>
    </>
  );
}
