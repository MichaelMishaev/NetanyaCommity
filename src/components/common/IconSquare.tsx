import { cn } from '@/lib/utils';
import { Icon, type IconName } from './Icon';

const COLOURS = {
  schools: 'bg-schools text-white',
  events: 'bg-events text-white',
  purchases: 'bg-purchases text-white',
  documents: 'bg-documents text-white',
  /** The vendors' mark: the colours of the home's ספקים circle (there is no solid suppliers colour). */
  suppliers: 'bg-suppliers-soft text-suppliers-ink',
} as const;

export type IconSquareColor = keyof typeof COLOURS;

/** A 32px category square with its icon, at the start of a list row. */
export function IconSquare({ icon, color }: { icon: IconName; color: IconSquareColor }) {
  return (
    <span aria-hidden="true" className={cn('grid size-8 shrink-0 place-items-center rounded-square', COLOURS[color])}>
      <Icon name={icon} className="size-[19px]" />
    </span>
  );
}
