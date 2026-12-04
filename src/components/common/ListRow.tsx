import Link from 'next/link';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Icon } from './Icon';

type ListProps = {
  /** Where the hairline between rows starts: past an `IconSquare` ("icon") or an `Avatar`. */
  inset?: 'icon' | 'avatar';
  /** From 1024px, two rows side by side, read in rows (for short rows in a full-width card). */
  wide?: boolean;
  /**
   * 2: compact tiles two to a row at every width, read in rows. The hairlines are the grid's gaps, so every tile is
   * divided from its neighbours on all sides whatever the count. A `featured` row, or a row with `span="full"`, takes
   * the whole row; give the last row `span="full"` when it is alone, so no empty cell is left.
   */
  columns?: 1 | 2;
  children: ReactNode;
};

/** A list of `ListRow`s, inside a `Card`. */
export function List({ inset = 'icon', wide = false, columns = 1, children }: ListProps) {
  return (
    // `role="list"` keeps the list semantics Safari drops from an unstyled list.
    <ul
      role="list"
      className={cn(
        'list-none',
        columns === 2
          ? // The grid's background shows only in the 0.5px gaps, as hairlines; each row paints the card's white.
            // The row's own inset hairline is not used here. Rounded like the card, so the first and last rows are too.
            'grid grid-cols-2 gap-[0.5px] overflow-hidden rounded-card bg-separator [&>li]:bg-card [&>li]:before:hidden'
          : // Padding 16 + leading + gap 12. The avatar is sized in rem, so its inset follows the text size.
            inset === 'avatar'
            ? '[--hairline-inset:calc(28px+2.5rem)]'
            : '[--hairline-inset:60px]',
        columns === 1 && wide && 'lg:grid lg:grid-cols-2 lg:[&>li:nth-child(2)]:before:hidden',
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
  /** The link leaves the site (a file, another site): it opens in a new tab. Say so in the row's `detail`. */
  external?: boolean | undefined;
  /** An `IconSquare` or an `Avatar`. */
  leading: ReactNode;
  title: ReactNode;
  detail?: ReactNode;
  /** Defaults to shown when the row is a link. */
  chevron?: boolean | undefined;
  /** `compact`: a tile of a two-column `List`, top-aligned, with a 32px `Avatar`; the title and detail wrap, never cut. */
  size?: 'regular' | 'compact';
  /**
   * The list's first and most important row, on a soft band of the action colour: a larger bold title and the detail
   * in the action colour's ink. In a two-column `List` it takes the whole row.
   */
  featured?: boolean | undefined;
  /** In a two-column `List`: `full` takes the whole row. */
  span?: 'cell' | 'full';
  /**
   * More of the row under its link: details and actions of their own (a call button). They are not in the link, so a
   * link is never nested in a link. On phones it uses the row's full width; from 768px it lines up with the title.
   * For a one-column `List`.
   */
  below?: ReactNode;
};

const rowClass = 'flex w-full gap-3 rounded-card text-start';
const rowSize = {
  regular: 'min-h-15 items-center px-4 py-2.5',
  compact: 'items-start gap-2.5 ps-3 pe-2.5 py-3',
} as const;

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
export function ListRow({
  id,
  href,
  external = false,
  leading,
  title,
  detail,
  chevron,
  size = 'regular',
  featured = false,
  span = 'cell',
  below,
}: ListRowProps) {
  const compact = size === 'compact';
  const content = (
    <>
      {/* In a tile the avatar sits on the name and position as one block, so it stays put when the name wraps. */}
      {compact ? <span className="mt-1 flex shrink-0">{leading}</span> : leading}
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            'block',
            featured ? 'text-[1.125rem] leading-[1.25] font-bold' : 'text-body font-semibold',
            compact && 'leading-[1.25]',
            // A long name wraps onto another line, balanced; it is never cut.
            (compact || featured) && 'text-balance wrap-break-word',
          )}
        >
          {title}
        </span>
        {detail !== undefined && detail !== null && (
          <span
            className={cn(
              'block text-subhead leading-[1.35]',
              featured ? 'font-semibold text-tint-ink' : 'text-label-3',
              (compact || featured) && 'text-balance',
              compact && 'mt-0.5',
            )}
          >
            {detail}
          </span>
        )}
      </span>
      {(chevron ?? href !== undefined) && <Icon name="chevron" className="size-4 self-center text-gray" />}
    </>
  );

  const rowClasses = cn(rowClass, rowSize[size]);
  return (
    <li
      id={id}
      className={cn(
        'relative min-w-0',
        hairlineClass,
        (featured || span === 'full') && 'col-span-full',
        featured && 'bg-linear-to-b from-tint-soft to-card',
      )}
    >
      {href !== undefined && external ? (
        <a href={href} target="_blank" rel="noopener noreferrer" className={cn(rowClasses, 'active:bg-fill')}>
          {content}
        </a>
      ) : href !== undefined ? (
        <Link href={href} className={cn(rowClasses, 'active:bg-fill')}>
          {content}
        </Link>
      ) : (
        <div className={rowClasses}>{content}</div>
      )}
      {below !== undefined && below !== null && (
        // Phone first: the full width of the row from its start edge, so two buttons fit side by side at 320px. From
        // 768px it starts where the title starts (the list's hairline inset). Tucked up under the link's padding.
        <div className="-mt-1 grid min-w-0 gap-2 ps-4 pe-4 pb-3 md:ps-[var(--hairline-inset,1rem)]">
          {below}
        </div>
      )}
    </li>
  );
}
