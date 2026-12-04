import type { Metadata } from 'next';
import { connection } from 'next/server';
import { LinkButton } from '@/components/common/Button';
import { Icon } from '@/components/common/Icon';
import { PageShell } from '@/components/common/PageShell';
import { RefreshOnRetry } from '@/components/common/RefreshOnRetry';
import { loadDirectory } from '@/components/suppliers/data';
import { VendorBrowser } from '@/components/suppliers/VendorBrowser';
import { suppliers as t } from '@/locales/he/suppliers';

export const metadata: Metadata = { title: t.meta.list };

type Props = { searchParams: Promise<{ q?: string | string[] }> };

/** The vendors, types first: public, read per request. `?q=` searches without JavaScript too. */
export default async function SuppliersPage({ searchParams }: Props) {
  await connection();
  const { q } = await searchParams;
  const state = await loadDirectory();
  return (
    <PageShell>
      <div className="grid gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-large-title font-bold">{t.list.title}</h1>
          <LinkButton href="/suppliers/new" variant="gray" aria-label={t.list.add}>
            <Icon name="plus" />
            {t.browse.add}
          </LinkButton>
        </div>
        <p className="max-w-[62ch] text-subhead leading-[1.55] text-label-2">{t.list.intro}</p>
      </div>
      <RefreshOnRetry>
        <VendorBrowser state={state} typeId={null} initialQuery={typeof q === 'string' ? q : ''} />
      </RefreshOnRetry>
    </PageShell>
  );
}
