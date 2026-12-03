import { cva, type VariantProps } from 'class-variance-authority';
import Link from 'next/link';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

/**
 * Primary: the capsule in the action colour (50px). Gray: `fill` with `tint-ink` text. Plain: `tint-ink` text only.
 * The label says what happens (design.md §7). All are 44px or taller.
 */
export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-1.5 rounded-full text-center font-semibold [&_svg]:size-[1.15em]',
  {
    variants: {
      variant: {
        primary:
          'press-lg min-h-[50px] gap-2 bg-tint bg-linear-to-b from-tint to-tint-deep px-5 text-body text-white shadow-primary',
        gray: 'press min-h-11 bg-fill px-4 text-subhead text-tint-ink',
        plain: 'press min-h-11 px-1.5 text-subhead text-tint-ink',
      },
    },
    defaultVariants: { variant: 'gray' },
  },
);

type Variant = VariantProps<typeof buttonVariants>['variant'];

export function Button({
  variant,
  className,
  type = 'button',
  ...props
}: ComponentProps<'button'> & { variant?: Variant }) {
  return <button type={type} className={cn(buttonVariants({ variant }), className)} {...props} />;
}

/** A link styled as a button. Point it only at pages that exist. */
export function LinkButton({
  variant,
  className,
  ...props
}: ComponentProps<typeof Link> & { variant?: Variant }) {
  return <Link className={cn(buttonVariants({ variant }), className)} {...props} />;
}
