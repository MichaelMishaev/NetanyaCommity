import Link from 'next/link';
import { LinkButton } from '@/components/common/Button';
import { Card } from '@/components/common/Card';
import { Icon, type IconName } from '@/components/common/Icon';
import { Section } from '@/components/common/Section';
import type { LoadState } from '@/components/suppliers/load-state';
import { typeEntries } from '@/components/suppliers/type-entries';
import { cn } from '@/lib/utils';
import { home } from '@/locales/he/home';
import { suppliers as list } from '@/locales/he/suppliers';
import type { SupplierCategory, SupplierListItem } from '@/server/contracts';

export const VENDORS_ID = 'vendors';

/** Six places: all six types, or five and one tile for the rest. */
const PLACES = 6;

type Directory = { suppliers: SupplierListItem[]; categories: SupplierCategory[] };

type TileProps = { href: string; icon: IconName; name: string; detail?: string; className: string; ink: string };

function Tile({ href, icon, name, detail, className, ink }: TileProps) {
  return (
    // Three across, two where the card is narrower than 270px, six from 560px; a short last row fills its width.
    <li className="min-w-0 grow basis-[calc((100%-1rem)/3)] @max-[270px]:basis-[calc((100%-0.5rem)/2)] @min-[560px]:basis-0">
      <Link
        href={href}
        className={cn(
          'press group flex h-full min-h-28 flex-col items-center gap-1.5 rounded-chip px-1 pt-2.5 pb-2 text-center ring-1 ring-inset',
          detail === undefined && 'justify-center',
          className,
        )}
      >
        <span
          className={cn(
            'grid size-10 shrink-0 place-items-center rounded-full bg-white transition-transform duration-300 ease-spring motion-safe:group-hover:scale-110 motion-safe:group-hover:-rotate-6',
            ink,
          )}
        >
          <Icon name={icon} className="size-5.5" />
        </span>
        <span className={cn('max-w-full text-footnote font-bold text-balance wrap-break-word', detail === undefined && ink)}>
          {name}
        </span>
        {detail !== undefined && <span className={cn('mt-auto text-caption font-semibold', ink)}>{detail}</span>}
      </Link>
    </li>
  );
}

/**
 * The home's way into the vendors (design.md §7 "Vendors shelf", D-051): a section with the count beside its
 * title; a card with the biggest types as coloured tiles, each opening its type; then the whole list and
 * adding a vendor. With fewer than two types there are no tiles; a failed read shows no numbers.
 */
export function VendorsShelf({ state }: { state: LoadState<Directory> }) {
  const data = state.kind === 'ok' ? state.data : undefined;
  const total = data?.suppliers.length ?? 0;
  const entries = data ? typeEntries(data.suppliers, data.categories) : [];
  // Biggest first, equal counts in the admin's order; "עוד ספקים" stays last.
  const ordered = entries.toSorted(
    (a, b) => Number(a.id === 'other') - Number(b.id === 'other') || b.count - a.count,
  );
  const shown = ordered.length < 2 ? [] : ordered.slice(0, ordered.length > PLACES ? PLACES - 1 : PLACES);
  const rest = shown.length === 0 ? 0 : ordered.length - shown.length;
  const lead =
    data && total === 0
      ? list.list.emptyTitle
      : shown.length > 0
        ? `${home.vendors.lead} ${home.vendors.ask}`
        : home.vendors.lead;

  return (
    <Section id={VENDORS_ID} title={home.vendors.title} count={total > 0 ? total : undefined}>
      <Card className="shelf-glow rise-rows @container">
        <p className="px-4 pt-3.5 text-subhead text-label-2">{lead}</p>
        {shown.length > 0 && (
          <ul role="list" className="flex list-none flex-wrap gap-2 px-3 pt-3">
            {shown.map((entry) => (
              <Tile
                key={entry.id}
                href={`/suppliers/types/${entry.id}`}
                icon={entry.icon}
                name={entry.name}
                detail={list.browse.count(entry.count)}
                className={cn(entry.hue.soft, entry.hue.rim)}
                ink={entry.hue.ink}
              />
            ))}
            {rest > 0 && (
              <Tile
                href="/suppliers"
                icon="grid"
                name={home.vendors.more(rest)}
                className="bg-fill-2 ring-separator"
                ink="text-tint-ink"
              />
            )}
          </ul>
        )}
        <div className="flex flex-wrap gap-2 p-3">
          <LinkButton href="/suppliers" variant="primary" className="flex-[3_1_auto]">
            {home.vendors.all}
          </LinkButton>
          <LinkButton href="/suppliers/new" variant="gray" className="min-h-[50px] flex-[1_1_auto]">
            <Icon name="plus" />
            {list.list.add}
          </LinkButton>
        </div>
      </Card>
    </Section>
  );
}
