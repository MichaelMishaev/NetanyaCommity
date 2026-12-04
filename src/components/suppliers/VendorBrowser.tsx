'use client';

import { useState, type ReactNode } from 'react';
import { Button, LinkButton } from '@/components/common/Button';
import { Card } from '@/components/common/Card';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { Icon } from '@/components/common/Icon';
import { List } from '@/components/common/ListRow';
import { matchesVendor } from '@/lib/vendor-search';
import { common } from '@/locales/he/common';
import { suppliers as t } from '@/locales/he/suppliers';
import type { SupplierCategory, SupplierListItem } from '@/server/contracts';
import { categoryStyle } from './category-style';
import type { LoadState } from './load-state';
import { TypeNav, TypeTiles, type TypeEntry } from './TypeTiles';
import { VendorRow } from './VendorRow';

type Directory = { suppliers: SupplierListItem[]; categories: SupplierCategory[] };

type VendorBrowserProps = {
  state: LoadState<Directory>;
  /** A type's id, `'other'` for vendors without one, or null for all vendors. */
  typeId: string | null;
  /** `?q=`: the search also works without JavaScript. */
  initialQuery: string;
};

/**
 * The vendor screens under their heading: search; then, with no search, the type tiles (all vendors) or one
 * type's list. From 1024px the types are a side column and the lists sit beside it.
 */
export function VendorBrowser({ state, typeId, initialQuery }: VendorBrowserProps) {
  const [query, setQuery] = useState(initialQuery);

  if (state.kind !== 'ok') {
    return (
      <Card className="lg:max-w-tablet">
        <ErrorState title={t.list.errorTitle} text={common.states.errorText} />
      </Card>
    );
  }
  const { suppliers, categories } = state.data;
  if (suppliers.length === 0) {
    return (
      <Card className="lg:max-w-tablet">
        <EmptyState icon="bag" title={t.list.emptyTitle} text={t.list.emptyText} />
      </Card>
    );
  }

  const typesOf = (vendor: SupplierListItem) => categories.filter((type) => vendor.categoryIds.includes(type.id));
  const inType = (id: string) =>
    suppliers.filter((vendor) => (id === 'other' ? typesOf(vendor).length === 0 : vendor.categoryIds.includes(id)));

  const entries: TypeEntry[] = categories
    .map((type) => ({ id: type.id, name: type.name, ...categoryStyle(type), count: inType(type.id).length }))
    .filter((entry) => entry.count > 0);
  const untyped = inType('other').length;
  if (untyped > 0) {
    entries.push({ id: 'other', name: t.browse.other, ...categoryStyle({ icon: 'bag', hue: 'amber' }), count: untyped });
  }

  function search(value: string) {
    setQuery(value);
    const url = new URL(window.location.href);
    if (value.trim() === '') url.searchParams.delete('q');
    else url.searchParams.set('q', value);
    window.history.replaceState(null, '', url);
  }

  const list = (vendors: SupplierListItem[], here: string | null) => (
    <Card>
      <List inset="avatar">
        {vendors.map((vendor, index) => (
          <VendorRow
            key={vendor.id}
            vendor={vendor}
            hue={index}
            types={typesOf(vendor).filter((type) => type.id !== here)}
            typesLead={here !== null && typesOf(vendor).length > 1 ? t.browse.alsoIn : undefined}
          />
        ))}
      </List>
    </Card>
  );

  const type = categories.find((candidate) => candidate.id === typeId);
  const typeName = typeId === 'other' ? t.browse.other : type?.name;
  const scope = typeId === null ? suppliers : inType(typeId);
  const searching = query.trim() !== '';
  const found = searching
    ? scope.filter((vendor) => matchesVendor(vendor, typesOf(vendor).map((item) => item.name), query))
    : [];

  let body: ReactNode;
  if (searching && found.length === 0) {
    body = (
      <Card className="grid justify-items-start gap-2 p-4">
        <p className="text-body font-bold" role="status">
          {t.browse.noResults(query.trim())}
        </p>
        <p className="text-subhead leading-normal text-label-2">{t.browse.noResultsText}</p>
        <div className="flex flex-wrap gap-2">
          {typeId === null ? (
            <Button variant="gray" onClick={() => search('')}>
              {t.browse.clear}
            </Button>
          ) : (
            <LinkButton href={`/suppliers?q=${encodeURIComponent(query.trim())}`} variant="gray">
              {t.browse.searchAll}
            </LinkButton>
          )}
          <LinkButton href="/suppliers/new" variant="plain">
            {t.list.add}
          </LinkButton>
        </div>
      </Card>
    );
  } else if (searching) {
    body = (
      <>
        <p role="status" className="px-1 text-subhead text-label-3">
          {t.browse.found(found.length, query.trim())}
        </p>
        {list(found, typeId)}
      </>
    );
  } else if (typeId === null) {
    body = (
      <>
        <h2 className="px-1 text-section font-bold lg:hidden">{t.browse.question}</h2>
        <TypeTiles entries={entries} />
        <div className="hidden gap-5 lg:grid">
          {entries.map((entry) => (
            <section key={entry.id} aria-labelledby={`type-${entry.id}`} className="grid gap-2">
              <h2 id={`type-${entry.id}`} className="px-1 text-section font-bold">
                {entry.name}
              </h2>
              {list(inType(entry.id), entry.id)}
            </section>
          ))}
        </div>
      </>
    );
  } else {
    body = (
      <>
        <p className="px-1 text-subhead text-label-3">{t.browse.count(scope.length)}</p>
        {scope.length > 0 && list(scope, typeId)}
        {type && (
          <LinkButton href={`/suppliers/new?type=${type.id}`} variant="plain" className="justify-self-start">
            <Icon name="plus" />
            {t.browse.addTo(typeName ?? '')}
          </LinkButton>
        )}
      </>
    );
  }

  return (
    <div className="grid gap-4">
      <form
        role="search"
        method="get"
        action={typeId === null ? '/suppliers' : `/suppliers/types/${typeId}`}
        onSubmit={(event) => event.preventDefault()}
        className="relative lg:max-w-tablet"
      >
        <label htmlFor="vendor-search" className="sr-only">
          {t.browse.searchLabel}
        </label>
        <Icon name="search" className="pointer-events-none absolute start-3.5 top-1/2 size-4.5 -translate-y-1/2 text-label-3" />
        <input
          id="vendor-search"
          type="search"
          name="q"
          enterKeyHint="search"
          autoComplete="off"
          placeholder={t.browse.searchPlaceholder}
          value={query}
          onChange={(event) => search(event.target.value)}
          className="min-h-12 w-full rounded-tile bg-fill ps-11 pe-3.5 text-body text-label"
        />
      </form>
      <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
        <TypeNav entries={entries} total={suppliers.length} current={typeId} />
        <div className="grid min-w-0 content-start gap-3">{body}</div>
      </div>
    </div>
  );
}
