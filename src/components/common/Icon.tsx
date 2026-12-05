import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

type IconDef = { filled: boolean; body: ReactNode };

/** The symbols of the approved mock (docs/uiux/mockups/design-c-ios27.html), 24×24. */
const ICONS = {
  dots: {
    filled: true,
    body: (
      <>
        <circle cx="5" cy="12" r="2" />
        <circle cx="12" cy="12" r="2" />
        <circle cx="19" cy="12" r="2" />
      </>
    ),
  },
  updown: { filled: false, body: <path d="m8 9 4-4 4 4M8 15l4 4 4-4" /> },
  /** Points to the inline end in RTL: "forward". */
  chevron: { filled: false, body: <path d="m15 18-6-6 6-6" /> },
  /** Points to the inline start in RTL: "back", as iOS draws it. */
  back: { filled: false, body: <path d="m9 18 6-6-6-6" /> },
  home: {
    filled: true,
    body: <path d="M12 2.6 2.6 10.2V20a1.5 1.5 0 0 0 1.5 1.5h5.4v-6.2h5v6.2h5.4a1.5 1.5 0 0 0 1.5-1.5v-9.8z" />,
  },
  school: {
    filled: true,
    body: (
      <>
        <path d="M12 3.5 1 9l11 5.5 8-4V16h2V9z" />
        <path d="M5.5 12.8V17c1.8 2 4.1 3 6.5 3s4.7-1 6.5-3v-4.2L12 16z" />
      </>
    ),
  },
  calendar: {
    filled: true,
    body: (
      <path d="M7 2a1 1 0 0 1 1 1v1h8V3a1 1 0 1 1 2 0v1h.5A2.5 2.5 0 0 1 21 6.5V8H3V6.5A2.5 2.5 0 0 1 5.5 4H6V3a1 1 0 0 1 1-1zM3 10h18v9.5a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 19.5z" />
    ),
  },
  bag: {
    filled: true,
    body: (
      <path d="M8 7V6a4 4 0 0 1 8 0v1h2.6a1 1 0 0 1 1 .9l1.2 12.5A1.5 1.5 0 0 1 19.3 22H4.7a1.5 1.5 0 0 1-1.5-1.6L4.4 7.9a1 1 0 0 1 1-.9zm2 0h4V6a2 2 0 0 0-4 0z" />
    ),
  },
  doc: {
    filled: true,
    body: <path d="M6 2h7v5a2 2 0 0 0 2 2h5v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm9 .6L19.4 7H15z" />,
  },
  people: {
    filled: true,
    body: (
      <>
        <circle cx="9" cy="8" r="3.6" />
        <path d="M2 20c0-4 3.1-6.2 7-6.2s7 2.2 7 6.2z" />
        <circle cx="17" cy="9" r="2.6" />
        <path d="M16.8 14c3 .1 5.2 2 5.2 5h-4.3c-.1-2-.8-3.7-2.1-4.8z" />
      </>
    ),
  },
  chart: {
    filled: true,
    body: (
      <>
        <rect x="3" y="11" width="4.5" height="10" rx="1.2" />
        <rect x="9.8" y="4" width="4.5" height="17" rx="1.2" />
        <rect x="16.6" y="8" width="4.5" height="13" rx="1.2" />
      </>
    ),
  },
  lock: {
    filled: true,
    body: (
      <path d="M7 10V8a5 5 0 0 1 10 0v2h.5a2.5 2.5 0 0 1 2.5 2.5v7a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 19.5v-7A2.5 2.5 0 0 1 6.5 10zm2 0h6V8a3 3 0 0 0-6 0z" />
    ),
  },
  search: {
    filled: false,
    body: (
      <>
        <circle cx="10.5" cy="10.5" r="6.8" strokeWidth="2.6" />
        <path d="m20.5 20.5-5-5" strokeWidth="2.6" />
      </>
    ),
  },
  clock: {
    filled: false,
    body: (
      <>
        <circle cx="12" cy="12" r="10" />
        <path d="M12 6v6l4 2" />
      </>
    ),
  },
  pin: {
    filled: false,
    body: (
      <>
        <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
        <circle cx="12" cy="10" r="3" />
      </>
    ),
  },
  alert: {
    filled: false,
    body: (
      <>
        <circle cx="12" cy="12" r="10" />
        <path d="M12 8v4M12 16h.01" />
      </>
    ),
  },
  check: { filled: false, body: <path d="M20 6 9 17l-5-5" /> },
  /** A link that leaves the site (added for the bylaws' original document, D-020). */
  external: {
    filled: false,
    body: <path d="M14 4h6v6M20 4l-9 9M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4" />,
  },
  x: { filled: false, body: <path d="M18 6 6 18M6 6l12 12" /> },
  /** Installing the site as an app (D-021): an arrow down onto a line. */
  install: { filled: false, body: <path d="M12 3.5v11.5m-4.5-4.5 4.5 4.5 4.5-4.5M5 20.5h14" /> },
  /** iOS's share button: a box open at the top with an arrow up out of it (D-021). */
  share: {
    filled: false,
    body: (
      <>
        <path d="M8.5 9H7a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-1.5" />
        <path d="M12 2.5v11M8.5 6 12 2.5 15.5 6" />
      </>
    ),
  },
  /** iOS's "add to home screen": a plus in a rounded square (D-021). */
  addSquare: {
    filled: false,
    body: (
      <>
        <rect x="3.5" y="3.5" width="17" height="17" rx="4" />
        <path d="M12 8v8M8 12h8" />
      </>
    ),
  },
  pause: {
    filled: true,
    body: (
      <>
        <rect x="6" y="4" width="4" height="16" rx="1" />
        <rect x="14" y="4" width="4" height="16" rx="1" />
      </>
    ),
  },
  play: { filled: true, body: <path d="m7 4 13 8-13 8z" /> },
  /** A folder: the file library. */
  folder: {
    filled: true,
    body: <path d="M4 4h5.2a2 2 0 0 1 1.5.7L12 6h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" />,
  },
  /** A clipboard with written lines: meeting protocols. */
  clipboard: {
    filled: false,
    body: (
      <>
        <rect x="4.5" y="4.5" width="15" height="17" rx="2.5" />
        <path d="M9 4.5V3h6v1.5M8.5 11h7M8.5 15h7" />
      </>
    ),
  },
  /** An arrow leaving a doorway (drawn for RTL, pointing to the inline end): signing out. */
  signOut: { filled: false, body: <path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M10 8l-4 4 4 4M6 12h10" /> },
  retry: {
    filled: false,
    body: (
      <>
        <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
        <path d="M3 3v5h5" />
      </>
    ),
  },
  inbox: {
    filled: false,
    body: (
      <>
        <path d="M22 12h-6l-2 3h-4l-2-3H2" />
        <path d="M5.5 5h13L22 12v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6z" />
      </>
    ),
  },
  building: { filled: false, body: <path d="M4 21V8l8-5 8 5v13M9 21v-6h6v6M2.5 21h19" /> },
  speaker: { filled: false, body: <path d="M4 9h4l5-4v14l-5-4H4zM16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11" /> },
  bulb: { filled: false, body: <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z" /> },
  book: { filled: false, body: <path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5zM5 19.5A1.5 1.5 0 0 0 6.5 21H19v-3" /> },
  balloon: { filled: false, body: <path d="M12 3a6 6 0 0 1 6 6c0 4-3 7-6 7s-6-3-6-7a6 6 0 0 1 6-6zM11 18h2l-1-2zM12 18c0 2-2 2-2 3.5" /> },
  utensils: { filled: false, body: <path d="M7 3v18M4.5 3v5a2.5 2.5 0 0 0 5 0V3M17 21V3c-2 1.5-3 4-3 7.5h3" /> },
  star: { filled: false, body: <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" /> },
  phone: { filled: false, body: <path d="M5 4h3l2 5-2.5 1.5a11 11 0 0 0 5 5L14 13l5 2v3a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z" /> },
  chat: { filled: false, body: <path d="M20 11.5a8.5 8.5 0 0 1-12.6 7.4L3 20l1.2-4.2A8.5 8.5 0 1 1 20 11.5z" /> },
  plus: { filled: false, body: <path d="M12 5v14M5 12h14" /> },
  /** Four squares: "the other types". */
  grid: {
    filled: false,
    body: (
      <>
        <rect x="4" y="4" width="6.5" height="6.5" rx="1.5" />
        <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" />
        <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" />
        <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" />
      </>
    ),
  },
  camera: {
    filled: false,
    body: (
      <>
        <path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" />
        <circle cx="12" cy="13.5" r="3.5" />
      </>
    ),
  },
  donut: {
    filled: false,
    body: (
      <>
        <circle cx="12" cy="12" r="8.5" />
        <circle cx="12" cy="12" r="3" />
      </>
    ),
  },
} as const satisfies Record<string, IconDef>;

export type IconName = keyof typeof ICONS;

/** Decorative by default (`aria-hidden`); name the control that holds it instead. 1.25em unless sized. */
export function Icon({ name, className }: { name: IconName; className?: string }) {
  const icon: IconDef = ICONS[name];
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      className={cn('size-[1.25em] shrink-0', className)}
      {...(icon.filled
        ? { fill: 'currentColor', stroke: 'none' }
        : {
            fill: 'none',
            stroke: 'currentColor',
            strokeWidth: 2,
            strokeLinecap: 'round' as const,
            strokeLinejoin: 'round' as const,
          })}
    >
      {icon.body}
    </svg>
  );
}
