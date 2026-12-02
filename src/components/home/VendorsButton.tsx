import Link from 'next/link';
import { Icon } from '@/components/common/Icon';
import { home } from '@/locales/he/home';

/** Full-width teal capsule to the vendors list (design.md §7 "Suppliers button"). */
export function VendorsButton() {
  return (
    <Link
      href="/suppliers"
      className="press-lg flex min-h-18 items-center gap-3 rounded-full bg-tint bg-linear-to-b from-tint to-tint-deep py-2.5 ps-5 pe-3.5 text-white shadow-primary select-none narrow:rounded-card"
    >
      <span className="grid size-12 shrink-0 place-items-center rounded-full bg-white text-tint">
        <Icon name="bag" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-body font-semibold">{home.vendors.title}</span>
        <span className="block text-sm text-on-tint-2">{home.vendors.text}</span>
      </span>
      <Icon name="chevron" className="size-4 text-on-tint-2" />
    </Link>
  );
}
