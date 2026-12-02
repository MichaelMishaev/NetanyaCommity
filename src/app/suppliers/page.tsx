import type { Metadata } from 'next';
import { connection } from 'next/server';
import { LinkButton } from '@/components/common/Button';
import { PageShell } from '@/components/common/PageShell';
import { RefreshOnRetry } from '@/components/common/RefreshOnRetry';
import { loadSupplierList } from '@/components/suppliers/data';
import { SupplierListView } from '@/components/suppliers/SupplierListView';
import { suppliers as t } from '@/locales/he/suppliers';

export const metadata: Metadata = { title: t.meta.list };

/** The vendors list: public, read per request, rendered fully on the server. */
export default async function SuppliersPage() {
  await connection();
  const state = await loadSupplierList();
  return (
    <PageShell>
      <div className="grid gap-3">
        <h1 className="text-large-title font-bold">{t.list.title}</h1>
        <p className="max-w-[62ch] text-subhead leading-[1.55] text-label-2">{t.list.intro}</p>
        <LinkButton href="/suppliers/new" variant="primary" className="lg:justify-self-start">
          {t.list.add}
        </LinkButton>
      </div>
      <RefreshOnRetry>
        <SupplierListView state={state} />
      </RefreshOnRetry>
    </PageShell>
  );
}
