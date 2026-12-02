import Link from 'next/link';
import type { ReactNode } from 'react';
import { common } from '@/locales/he/common';
import { cn } from '@/lib/utils';
import { Icon } from './Icon';

type SectionProps = {
  /** The section's anchor; the heading gets `${id}-title`. */
  id: string;
  title: ReactNode;
  /** Shown only while the section's list shows (design.md §8). */
  count?: number | undefined;
  /** An optional "all" link at the end of the header. */
  action?: { href: string; label: string } | undefined;
  className?: string | undefined;
  children: ReactNode;
};

/**
 * A section: h2 title on the grey page, optional count and end link; put a `Card` in `children`. The
 * count sits beside the h2, not in it, so the heading's and the section's names are the title alone.
 */
export function Section({ id, title, count, action, className, children }: SectionProps) {
  const titleId = `${id}-title`;
  return (
    <section id={id} aria-labelledby={titleId} className={cn('min-w-0', className)}>
      <div className="mb-1 flex min-h-11 flex-wrap items-center justify-between gap-x-2 px-1">
        <div className="flex flex-wrap items-center gap-x-2">
          <h2 id={titleId} className="text-section font-bold">
            {title}
          </h2>
          {count !== undefined && (
            <em className="inline-flex min-h-6 items-center rounded-full bg-fill px-[9px] text-footnote font-bold text-label-2 not-italic">
              <span className="sr-only">{common.countPrefix}</span>
              {count}
            </em>
          )}
        </div>
        {action && (
          <Link href={action.href} className="inline-flex min-h-11 items-center gap-0.5 text-base text-tint-ink">
            {action.label}
            <Icon name="chevron" className="size-4" />
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}
