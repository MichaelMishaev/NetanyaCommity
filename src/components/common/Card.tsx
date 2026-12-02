import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

/** The white grouped card on the grey page (design.md §1, radius 26). */
export function Card({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('rounded-card bg-card', className)} {...props} />;
}
