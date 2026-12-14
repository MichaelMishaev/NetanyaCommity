import Link from 'next/link';
import { Icon, type IconName } from '@/components/common/Icon';
import type { Hue } from '@/components/common/hues';
import { cn } from '@/lib/utils';
import { suppliers as t } from '@/locales/he/suppliers';
import styles from './TypeTiles.module.css';

/** A type as the list screens show it: where it leads, how it looks and how many vendors it has. */
export type TypeEntry = { id: string; name: string; icon: IconName; hue: Hue; count: number };

function Square({ entry }: { entry: TypeEntry }) {
  return (
    <span className={cn('grid size-9 shrink-0 place-items-center rounded-square', entry.hue.soft, entry.hue.ink)}>
      <Icon name={entry.icon} className="size-5" />
    </span>
  );
}

/** F04: the mobile directory uses the layered Stack tiles. */
export function TypeTiles({ entries }: { entries: TypeEntry[] }) {
  return (
    <ul data-testid="type-tiles" role="list" className="grid list-none grid-cols-2 gap-2 md:grid-cols-3 lg:hidden">
      {entries.map((entry) => (
        <li key={entry.id} className="min-w-0">
          <Link
            href={`/suppliers/types/${entry.id}`}
            className={cn(
              'press grid h-full min-h-21 grid-cols-[minmax(0,1fr)_auto] content-center items-center gap-x-1 gap-y-1.5 rounded-tile px-2.5 py-2',
              styles.tile,
            )}
          >
            <span aria-hidden="true" className={cn('relative isolate col-span-full h-7 w-14', entry.hue.ink)}>
              <span className={cn(styles.layer, 'start-1 rotate-12', entry.hue.soft)} />
              <span className={cn(styles.layer, 'start-6 -rotate-12 bg-current/25')} />
              <span className={cn(styles.layer, 'start-3 translate-y-0.5 rotate-4', entry.hue.soft)}>
                <Icon name={entry.icon} className="size-4" />
              </span>
            </span>
            <span className="min-w-0">
              <span className="block text-footnote leading-tight font-bold wrap-break-word">{entry.name}</span>
              <span className="block text-footnote text-label-3">{t.browse.count(entry.count)}</span>
            </span>
            <Icon name="chevron" className="size-3 text-tint-ink/65" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** From 1024px the types are a side column. */
export function TypeNav({ entries, total, current }: { entries: TypeEntry[]; total: number; current: string | null }) {
  const row = 'flex min-h-11 items-center gap-2.5 rounded-tile px-2.5 text-subhead aria-[current]:bg-tint-soft aria-[current]:font-semibold';
  return (
    <nav aria-label={t.browse.types} className="hidden self-start rounded-card bg-card p-1.5 lg:block">
      <ul role="list" className="list-none">
        <li>
          <Link href="/suppliers" aria-current={current === null ? 'page' : undefined} className={row}>
            <span className="grid size-9 shrink-0 place-items-center rounded-square bg-suppliers-soft text-suppliers-ink">
              <Icon name="bag" className="size-5" />
            </span>
            <span className="min-w-0 flex-1">{t.browse.allTypes}</span>
            <span className="text-footnote text-label-3">{total}</span>
          </Link>
        </li>
        {entries.map((entry) => (
          <li key={entry.id}>
            <Link
              href={`/suppliers/types/${entry.id}`}
              aria-current={current === entry.id ? 'page' : undefined}
              className={row}
            >
              <Square entry={entry} />
              <span className="min-w-0 flex-1 wrap-break-word">{entry.name}</span>
              <span className="text-footnote text-label-3">{entry.count}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
