import Link from 'next/link';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Icon } from './Icon';

type ListProps = {
  /** Where the hairline between rows starts: past an `IconSquare` ("icon") or an `Avatar`. */
  inset?: 'icon' | 'avatar';
  /** From 1024px, two rows side by side, read in rows (for short rows in a full-width card). */
  wide?: boolean;
  children: ReactNode;
};

/** A list of `ListRow`s, inside a `Card`. */
export function List({ inset = 'icon', wide = false, children }: ListProps) {
  return (
    <ul
      className={cn(
        'list-none',
        // Padding 16 + leading + gap 12. The avatar is sized in rem, so its inset follows the text size.
        inset === 'avatar' ? '[--hairline-inset:calc(28px+2.5rem)]' : '[--hairline-inset:60px]',
        wide && 'lg:grid lg:grid-cols-2 lg:[&>li:nth-child(2)]:before:hidden',
      )}
    >
      {children}
    </ul>
  );
}

type ListRowProps = {
  /** An anchor on the row, so a link to it lands there. */
  id?: string | undefined;
  /** When set, the whole row is the link. */
  href?: string | undefined;
  /** An `IconSquare` or an `Avatar`. */
  leading: ReactNode;
  title: ReactNode;
  detail?: ReactNode;
  /** Defaults to shown when the row is a link. */
  chevron?: boolean | undefined;
};

const rowClass = 'flex min-h-15 w-full items-center gap-3 rounded-card px-4 py-2.5 text-start';

/** The hairline above every row but the first: from past the leading icon to the inline end. */
const hairlineClass = [
  'not-first:before:absolute',
  'not-first:before:top-0',
  'not-first:before:end-0',
  'not-first:before:start-(--hairline-inset)',
  'not-first:before:h-[0.5px]',
  'not-first:before:bg-separator',
].join(' ');

/** A 60px+ row of a `List`: leading icon, title, detail and chevron. Render it inside `List`. */
export function ListRow({ id, href, leading, title, detail, chevron }: ListRowProps) {
  const content = (
    <>
      {leading}
      <span className="min-w-0 flex-1">
        <span className="block text-body font-semibold">{title}</span>
        {detail !== undefined && detail !== null && (
          <span className="block text-subhead leading-[1.35] text-label-3">{detail}</span>
        )}
      </span>
      {(chevron ?? href !== undefined) && <Icon name="chevron" className="size-4 text-gray" />}
    </>
  );

  return (
    <li id={id} className={cn('relative', hairlineClass)}>
      {href !== undefined ? (
        <Link href={href} className={cn(rowClass, 'active:bg-fill')}>
          {content}
        </Link>
      ) : (
        <div className={rowClass}>{content}</div>
      )}
    </li>
  );
}
