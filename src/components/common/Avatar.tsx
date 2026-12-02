import { initials } from '@/lib/initials';
import { cn } from '@/lib/utils';

const COLOURS = ['bg-avatar-1', 'bg-avatar-2', 'bg-avatar-3', 'bg-avatar-4'] as const;

/**
 * Initials in white on one of the four design.md colours, rotating by `index`. Decorative: the name is
 * always written beside it. No photos of people. 40px at the default text size; sized in rem, so the
 * circle grows with the reader's text size and the initials never outgrow it.
 */
export function Avatar({ name, index }: { name: string; index: number }) {
  const colour = COLOURS[((index % COLOURS.length) + COLOURS.length) % COLOURS.length];
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid size-[2.5rem] shrink-0 place-items-center rounded-full text-sm font-bold whitespace-nowrap text-white',
        colour,
      )}
    >
      {initials(name)}
    </span>
  );
}
