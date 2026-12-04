import type { ReactNode } from 'react';
import type { RoleKind } from '@/lib/role-kind';

/** One line style for all: 24×24, 1.75 stroke, round ends (the approved mock, D-049). */
const PATHS: Record<RoleKind, ReactNode> = {
  chair: <path d="M12 3.5l2.5 5.1 5.6.8-4 3.9.9 5.6L12 16.3 7 18.9l.9-5.6-4-3.9 5.6-.8z" />,
  secretary: <path d="M14.5 4.5l5 5L9 20H4v-5zM12.5 6.5l5 5M14 20h6" />,
  treasurer: (
    <>
      <ellipse cx="12" cy="6.5" rx="7" ry="2.8" />
      <path d="M5 6.5v5c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8v-5M5 11.5v5c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8v-5" />
    </>
  ),
  speaker: <path d="M4 10v4h3l7 4.5v-13L7 10zM17.5 9a4 4 0 0 1 0 6" />,
  special: <path d="M12 19.5s-7.5-4.6-7.5-10A4.2 4.2 0 0 1 12 7a4.2 4.2 0 0 1 7.5 2.5c0 5.4-7.5 10-7.5 10zM8.5 11.5h2l1-2 1.5 4 1-2h1.5" />,
  religious: <path d="M12 6.5C10.3 5.2 7.8 4.5 4 4.5v13c3.8 0 6.3.7 8 2 1.7-1.3 4.2-2 8-2v-13c-3.8 0-6.3.7-8 2zM12 6.5v13" />,
  secondary: <path d="M2.5 9.5L12 5l9.5 4.5L12 14zM6.5 11.5v4.3c0 1.3 2.5 2.7 5.5 2.7s5.5-1.4 5.5-2.7v-4.3M21.5 9.5v5" />,
  primary: (
    <>
      <rect x="5" y="7.5" width="14" height="13" rx="3.5" />
      <path d="M7 7.5V6a5 5 0 0 1 10 0v1.5M9 13.5h6M9 20.5v-4h6v4" />
    </>
  ),
  kinder: (
    <>
      <rect x="4" y="12" width="7" height="7" rx="1.5" />
      <rect x="13" y="12" width="7" height="7" rx="1.5" />
      <rect x="8.5" y="4.5" width="7" height="7" rx="1.5" />
    </>
  ),
  member: (
    <>
      <circle cx="9" cy="8.5" r="3.2" />
      <circle cx="16.5" cy="9.5" r="2.6" />
      <path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5M16 14.2c2.4 0 4 1.5 4.5 4.3" />
    </>
  ),
};

/** Decorative: the position is written beside it. */
export function RoleIcon({ kind, className }: { kind: RoleKind; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      data-role={kind}
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {PATHS[kind]}
    </svg>
  );
}
