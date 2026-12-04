import { initials } from '@/lib/initials';
import { cn } from '@/lib/utils';
import { hueAt } from './hues';

const SIZES = {
  /** 32px: a compact tile, two to a row (the citywide leadership's members). */
  sm: 'size-[2rem] text-[0.75rem]',
  /** 40px at the default text size: a list row. */
  md: 'size-[2.5rem] text-sm',
  /** 44px: the first member of the citywide leadership, in its compact lead row. */
  ml: 'size-[2.75rem] text-base',
  /** 56px: the first member of a committee. */
  lg: 'size-[3.5rem] text-headline',
} as const;

type AvatarProps = {
  name: string;
  size?: keyof typeof SIZES;
  /** `soft`: ink on a soft logo colour, chosen by `hue`. `solid`: white on the action colour inside the logo's yellow ring. */
  tone?: 'soft' | 'solid';
  /** The position in the list: the soft tone takes the logo's colours in turn. */
  hue?: number;
};

/**
 * A monogram: the name's initials on one of the logo's colours (design.md §2, D-022). The colour only
 * tells neighbours apart; it carries no meaning. Decorative: the name is always written beside it. No
 * photos of people. Sized in rem, so the circle grows with the reader's text size and the initials never
 * outgrow it.
 */
export function Avatar({ name, size = 'md', tone = 'soft', hue = 0 }: AvatarProps) {
  const colours = hueAt(hue);
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid shrink-0 place-items-center rounded-full font-bold whitespace-nowrap',
        SIZES[size],
        tone === 'solid'
          ? 'bg-tint bg-linear-to-b from-tint to-tint-deep text-white shadow-crest'
          : cn(colours.soft, colours.ink, colours.rim, 'ring-1 ring-inset'),
      )}
    >
      {initials(name)}
    </span>
  );
}
