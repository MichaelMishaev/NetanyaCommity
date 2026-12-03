'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Avatar } from '@/components/common/Avatar';
import { Button } from '@/components/common/Button';
import { Icon } from '@/components/common/Icon';
import { cn } from '@/lib/utils';
import { schools as t } from '@/locales/he/schools';
import type { PublicSchool } from '@/server/contracts';
import styles from './schools.module.css';

/** The lit school, the one the light has just left (it leaves downward), and a count that restarts the timer line. */
type Light = { on: string | null; off: string | null; beat: number };
const DARK: Light = { on: null, off: null, beat: 0 };

/** The rows that can be lit, in list order, and those of them on screen now. */
type Stage = { order: readonly string[]; seen: ReadonlySet<string> };
const EMPTY_STAGE: Stage = { order: [], seen: new Set() };

/** Keeps the light on screen: it stays where it is while that row shows, else moves to the first row that does. */
function settle(light: Light, { order, seen }: Stage): Light {
  if (light.on !== null && seen.has(light.on)) return light;
  const first = order.find((id) => seen.has(id)) ?? null;
  return first === light.on ? light : { on: first, off: light.on, beat: light.beat + 1 };
}

/** Moves the light to the next row on screen, back to the first after the last. */
function advance(light: Light, { order, seen }: Stage): Light {
  const shown = order.filter((id) => seen.has(id));
  if (shown.length === 0) return light.on === null ? light : { on: null, off: light.on, beat: light.beat + 1 };
  const next = shown[(shown.indexOf(light.on ?? '') + 1) % shown.length] ?? null;
  return { on: next, off: next === light.on ? null : light.on, beat: light.beat + 1 };
}

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';
const hasMatchMedia = () => typeof window.matchMedia === 'function';

function subscribeReducedMotion(onChange: () => void) {
  if (!hasMatchMedia()) return () => {};
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}
const prefersReducedMotion = () => hasMatchMedia() && window.matchMedia(REDUCED_MOTION).matches;
/** The server's markup is the still list; the light starts only once the browser says motion is welcome. */
const stillOnServer = () => true;

function subscribeHiddenTab(onChange: () => void) {
  document.addEventListener('visibilitychange', onChange);
  return () => document.removeEventListener('visibilitychange', onChange);
}
const tabIsHidden = () => document.hidden;
const shownOnServer = () => false;

/*
 * A row counts as on screen when most of it is clear of the top bar and of the tab bar, where the rows
 * finish rising (`rise-rows`).
 */
const ON_SCREEN: IntersectionObserverInit = { rootMargin: '-64px 0px -140px 0px', threshold: 0.6 };

/**
 * The list of schools, and the light that walks down it (D-008, design.md §6): every 3.2s the next school on
 * screen gets a soft band, its chairperson's monogram grows inside a ring of the logo's colours, and a line
 * along the band shows the time left. Schools without a chairperson are passed over. The light only visits
 * rows on screen, so it is seen with 4 schools and with 40.
 *
 * The timer is the line's own CSS animation: when it ends the light moves on, so pausing it (the button, a
 * mouse over the list, focus inside it, a hidden tab) pauses everything and it resumes where it stopped. With
 * reduced motion or without JavaScript there is no light and no button: the list is complete without them.
 */
export function SchoolsRoll({ schools }: { schools: readonly PublicSchool[] }) {
  const reduced = useSyncExternalStore(subscribeReducedMotion, prefersReducedMotion, stillOnServer);
  const hidden = useSyncExternalStore(subscribeHiddenTab, tabIsHidden, shownOnServer);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [light, setLight] = useState<Light>(DARK);
  const listRef = useRef<HTMLUListElement>(null);
  const stageRef = useRef<Stage>(EMPTY_STAGE);

  // Only a school with a chairperson can be lit. One alone is lit and stays: nothing moves, so no button.
  const lightable = schools.filter((school) => school.chair !== null).map((school) => school.id);
  const lightableKey = lightable.join(' ');
  const cycling = lightable.length > 1;
  const moving = !reduced && lightable.length > 0;
  const shown = moving ? light : DARK;

  useEffect(() => {
    const list = listRef.current;
    // While paused nothing is watched, so scrolling does not move the light either.
    if (!moving || paused || !list || typeof IntersectionObserver !== 'function') return;
    const rows = Array.from(list.querySelectorAll<HTMLElement>('[data-lightable]'));
    const seen = new Set<string>();
    const stage: Stage = { order: rows.map((row) => row.dataset.id ?? ''), seen };
    stageRef.current = stage;
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const id = (entry.target as HTMLElement).dataset.id ?? '';
        if (entry.isIntersecting) seen.add(id);
        else seen.delete(id);
      }
      setLight((current) => settle(current, stage));
    }, ON_SCREEN);
    for (const row of rows) observer.observe(row);
    return () => observer.disconnect();
  }, [moving, paused, lightableKey]);

  const held = paused || hovered || focused || hidden;

  return (
    <>
      <ul
        ref={listRef}
        className={cn(styles.list, 'list-none')}
        data-cycling={cycling ? '' : undefined}
        data-held={held ? '' : undefined}
        // A finger has no hover to end, so only a mouse holds the light.
        onPointerEnter={(event) => event.pointerType === 'mouse' && setHovered(true)}
        onPointerLeave={() => setHovered(false)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
      >
        {schools.map((school, index) => {
          const lit = shown.on === school.id;
          return (
            <li
              key={school.id}
              data-id={school.id}
              data-lightable={school.chair ? '' : undefined}
              data-light={lit ? 'on' : shown.off === school.id ? 'off' : undefined}
              className={cn(styles.row, 'relative isolate flex min-h-16 items-center gap-3 px-4 py-2.5')}
            >
              <span aria-hidden="true" className={styles.band}>
                {lit && cycling && (
                  <span
                    key={shown.beat}
                    className={styles.bar}
                    onAnimationEnd={() => setLight((current) => advance(current, stageRef.current))}
                  />
                )}
              </span>
              {school.chair ? (
                <span className={styles.crest}>
                  <Avatar name={school.chair.fullName} hue={index} />
                </span>
              ) : (
                <span
                  aria-hidden="true"
                  className="grid size-[2.5rem] shrink-0 place-items-center rounded-full bg-fill text-label-3"
                >
                  <Icon name="school" />
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className="block text-body font-semibold text-balance wrap-break-word">{school.name}</span>
                <span
                  className={cn(
                    'block text-subhead leading-[1.35] text-balance wrap-break-word',
                    school.chair ? 'text-label-2' : 'text-label-3',
                  )}
                >
                  {school.chair ? t.chair(school.chair.positionTitle, school.chair.fullName) : t.noChair}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
      {/* The button's place is kept from the first paint (no jump when it arrives), and not at all with reduced motion. */}
      {cycling && (
        <div className="flex min-h-11 px-2.5 pb-1.5 motion-reduce:hidden">
          {moving && (
            <Button variant="plain" onClick={() => setPaused((value) => !value)}>
              <Icon name={paused ? 'play' : 'pause'} />
              {paused ? t.resume : t.pause}
            </Button>
          )}
        </div>
      )}
    </>
  );
}
