import Link from 'next/link';
import { Icon } from '@/components/common/Icon';
import { home } from '@/locales/he/home';

/**
 * The way into the vendors list (design.md §7 "Suppliers button", D-019, D-022): a card in the action
 * colour, the page's one solid colour, with darker rings; the icon in a white circle, the name, one line and a round chevron. Its rings grow as it
 * scrolls through the screen (--card is its view timeline). It fades in without moving: a layout check
 * measures where it sits.
 */
export function VendorsButton() {
  return (
    <Link
      href="/suppliers"
      className="press-lg enter-fade group relative isolate flex min-h-20 items-center gap-3.5 overflow-hidden rounded-card bg-tint bg-linear-to-b from-tint to-tint-deep py-3.5 ps-4 pe-3.5 text-white shadow-primary select-none [--enter-i:6] [view-timeline-name:--card]"
    >
      {/* Centred on the card's lower end corner, so only arcs show. */}
      <span aria-hidden="true" className="rings rings-scroll absolute -end-45 -bottom-45 -z-1 size-90" />
      <span className="grid size-12 shrink-0 place-items-center rounded-full bg-white text-tint">
        <Icon name="bag" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-headline font-bold">{home.vendors.title}</span>
        <span className="block text-subhead leading-[1.35] text-on-tint-2">{home.vendors.text}</span>
      </span>
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-white/15 transition-transform duration-300 ease-spring rtl:group-hover:-translate-x-1">
        <Icon name="chevron" className="size-4" />
      </span>
    </Link>
  );
}
