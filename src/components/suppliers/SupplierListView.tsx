import { Card } from '@/components/common/Card';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { IconSquare } from '@/components/common/IconSquare';
import { List, ListRow } from '@/components/common/ListRow';
import { common } from '@/locales/he/common';
import { suppliers as t } from '@/locales/he/suppliers';
import type { SupplierListItem } from '@/server/contracts';
import type { LoadState } from './load-state';

/**
 * The vendors list in one white card: name, address and phone per row, each a link to the vendor. Every row
 * leads with the same vendors mark (the bag in the ספקים colours), not a person-style avatar. Missing values
 * read "לא צוינה כתובת" / "לא צוין טלפון", never blank. Phones are left-to-right. From 1024px the card
 * stops at 720px, so a row's chevron stays near its name (UX-P11).
 */
export function SupplierListView({ state }: { state: LoadState<SupplierListItem[]> }) {
  return (
    <Card className="lg:max-w-tablet">
      <Body state={state} />
    </Card>
  );
}

function Body({ state }: { state: LoadState<SupplierListItem[]> }) {
  if (state.kind !== 'ok') {
    return <ErrorState title={t.list.errorTitle} text={common.states.errorText} />;
  }
  if (state.data.length === 0) {
    return <EmptyState icon="bag" title={t.list.emptyTitle} text={t.list.emptyText} />;
  }
  return (
    <List inset="icon">
      {state.data.map((supplier) => (
        <ListRow
          key={supplier.id}
          href={`/suppliers/${supplier.id}`}
          leading={<IconSquare icon="bag" color="suppliers" />}
          title={supplier.name}
          detail={
            <>
              <span className="block">{supplier.address ?? t.list.noAddress}</span>
              <span className="block">
                {supplier.phone === null ? (
                  t.list.noPhone
                ) : (
                  <span dir="ltr" className="inline-block">
                    {supplier.phone}
                  </span>
                )}
              </span>
            </>
          }
        />
      ))}
    </List>
  );
}
